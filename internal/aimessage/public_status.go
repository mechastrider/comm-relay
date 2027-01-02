package aimessage

import (
	"context"
	"log/slog"
	"slices"

	"strings"
	"time"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/observability"
	"github.com/mechastrider/comm-relay/internal/store"
)

// PublicStatus contains only audience-safe data, never moderation diagnostics.
type PublicStatus struct {
	Cancellation   string `json:"cancellation_reason,omitempty"`
	configRevision string
	CooldownUntil  int64  `json:"cooldown_until_ms,omitempty"`
	Reaction       string `json:"reaction,omitempty"`
	Type           string `json:"type"`
	Platform       string `json:"message_platform"`
	MessageID      string `json:"message_id"`
	Name           string `json:"name"`
	Kind           string `json:"kind"`
	State          string `json:"state"`
	Revision       int    `json:"revision"`
	DisplayText    string `json:"display_text"`
	CharacterName  string `json:"character_name"`
}

func publicStatus(j *Job) PublicStatus {
	text := j.PublicText
	// Old dispatched records completed all moderation stages before publication.
	if text == "" && j.State == "dispatched" && j.Prepared != nil {
		text = j.Prepared.DisplayText
		if j.Kind == "character_reply" || j.Keyword != nil {
			text = j.OriginalText
		}
	}
	if j.State == "rejected" {
		text = ""
	}
	reason := ""
	if j.State == "canceled" {
		switch j.ErrorCode {
		case "scene_closed":
			reason = "scene_closed"
		case "scene_started", "episode_reset":
			reason = "scene_changed"
		}
	}
	return PublicStatus{Reaction: j.Reaction, Type: "ai_message_status", Platform: j.Platform, MessageID: j.MessageID, Name: j.Name, Kind: j.Kind, State: j.State, Cancellation: reason, Revision: j.Revision, DisplayText: text, CharacterName: j.CharacterName}
}

func (s *Service) emitStatus(j *Job) {
	if !j.Streamer {
		s.emit(publicStatus(j))
	}
}

// MessageStatus projects the same data for restored history and live updates.
func (s *Service) MessageStatus(platform, id string) *PublicStatus {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, j := range s.jobs {
		if !j.Streamer && j.Platform == platform && j.MessageID == id {
			v := publicStatus(j)
			return &v
		}
	}
	if v, ok := s.admissionStatuses[platform+"\x00"+id]; ok {
		return &v
	}
	return nil
}

// MessageState returns the safe lifecycle state for operator message rows.
func (s *Service) MessageState(platform, id string) string {
	if v := s.MessageStatus(platform, id); v != nil {
		return v.State
	}
	return "not_accepted"
}

// PublishedText returns only approved viewer text, never a character answer.
func (s *Service) PublishedText(platform, id string) string {
	if v := s.MessageStatus(platform, id); v != nil {
		return v.DisplayText
	}
	return ""
}

type admissionError struct {
	category    error
	reason      string
	waitSeconds int
}

func decline(category error, reason string, wait time.Duration) *admissionError {
	return &admissionError{category: category, reason: reason, waitSeconds: int((wait + time.Second - 1) / time.Second)}
}

// AdmissionReason returns a localized-status key for an operator action.
func AdmissionReason(err error) string {
	if rejection, ok := errors.As[*admissionError](err); ok {
		return rejection.reason
	}
	return ""
}

func (e *admissionError) Error() string { return e.category.Error() + ": " + e.reason }
func (e *admissionError) Unwrap() error { return e.category }

// ReportAdmission records bounded safe failure feedback without provider work.
func (s *Service) ReportAdmission(ctx context.Context, platform, id, name, kind string, err error) {
	reaction := ""
	if config.ValidReaction(kind) {
		reaction, kind = kind, "host_reaction"
	}
	var cooldownUntil int64
	state := "storage_error"
	attrs := []slog.Attr{slog.String("platform", platform), slog.String("message_id", id)}
	if rejection, ok := errors.As[*admissionError](err); ok {
		state = rejection.reason
		if rejection.waitSeconds > 0 {
			if state == "viewer_cooldown" || state == "global_interval" {
				cooldownUntil = s.now().Add(time.Duration(rejection.waitSeconds) * time.Second).UnixMilli()
			}
			attrs = append(attrs, slog.Int("wait_seconds", rejection.waitSeconds))
		}
	}
	clog.LogAttrs(ctx, slog.LevelInfo, "AI message admission declined", append(attrs, slog.String("cause", state))...)
	if v := s.MessageStatus(platform, id); v != nil {
		s.emit(v)
		return
	}
	if kind == "" {
		kind = "speech"
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	v := PublicStatus{configRevision: s.revision, CooldownUntil: cooldownUntil, Reaction: reaction, Type: "ai_message_status", Platform: platform, MessageID: id, Name: name, Kind: kind, State: state, Revision: 1}
	if s.admissionStatuses == nil {
		s.admissionStatuses = map[string]PublicStatus{}
	}
	if len(s.admissionStatuses) >= 100 {
		for key := range s.admissionStatuses {
			delete(s.admissionStatuses, key)
			break
		}
	}
	s.admissionStatuses[platform+"\x00"+id] = v
	observability.Default.RecordAIMessage("not_accepted")
	s.emit(v)
}

func (s *Service) publishApproved(ctx context.Context, id string, c config.AIMessages) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.syncLocked(ctx)
	j := s.jobs[id]
	if j == nil || terminal(j.State) || ctx.Err() != nil || j.Prepared == nil {
		return false
	}
	j.PublicText = j.Prepared.DisplayText
	if j.Kind == "character_reply" || j.Keyword != nil {
		j.PublicText = j.OriginalText
	}
	for _, ch := range c.Characters {
		if ch.ID == j.Prepared.CharacterID {
			j.CharacterName = ch.Label
			break
		}
	}
	if err := s.saveLocked(ctx, j); err != nil {
		clog.Errorf(ctx, "publish approved AI text: %w", err)
		return false
	}
	return true
}

// HasSpeechConflict preserves pre-existing catalog routes without deleting data.
func HasSpeechConflict(db *store.Store) bool {
	if db == nil {
		return false
	}
	commands, err := db.ListCommands()
	if err != nil {
		return true
	}
	for _, cmd := range commands {
		if cmd.Action == store.CommandActionAlert {
			continue
		}
		for _, token := range append([]string{cmd.Trigger}, cmd.Aliases...) {
			if IsSpeechTrigger(token) {
				return true
			}
		}
	}
	return false
}

func (s *Service) providerReadiness(c config.Config) string {
	for _, item := range []struct {
		name    string
		profile config.AIProvider
	}{{"llm", c.AIMessages.LLM}, {"tts", c.AIMessages.TTS}} {
		if strings.TrimSpace(item.profile.Model) == "" || !config.ValidAIEndpoint(item.profile.BaseURL) || s.provider.key(item.profile, item.name == "tts") == "" {
			return item.name + "_not_configured"
		}
	}
	return "ready"
}

func (s *Service) readiness(c config.Config, target string) string {
	if c.AIMessages.Paused {
		return "paused"
	}
	if target == "" && HasSpeechConflict(s.db) {
		return "trigger_conflict"
	}
	if state := s.providerReadiness(c); state != "ready" {
		return state
	}
	for _, ch := range c.AIMessages.Characters {
		if s.show.Phase == "discussion" && slices.Contains(s.show.scene.ScriptOnly, ch.ID) {
			continue
		}
		if (target != "" && ch.ID != target) || (target == "" && ch.SpeechDisabled) || ch.VoiceID == "" {
			continue
		}
		for _, im := range ch.Images {
			if _, err := s.resolve(ch, im); err == nil {
				return "ready"
			}
		}
	}
	return "character_not_configured"
}

func (s *Service) availableReadiness(c config.Config) string {
	state := s.readiness(c, "")
	if state == "ready" || state == "paused" {
		return state
	}
	for _, rule := range c.AIMessages.KeywordRules {
		target := rule.CharacterID
		if target == "" {
			target = c.AIMessages.HostID
		}
		if rule.Enabled && s.readiness(c, target) == "ready" {
			return "ready"
		}
	}
	for _, r := range c.AIMessages.Reactions {
		if r.Enabled && s.readiness(c, c.AIMessages.HostID) == "ready" {
			return "ready"
		}
	}
	for _, ch := range c.AIMessages.Characters {
		if ch.ChatAddress != nil && ch.ChatAddress.Enabled && s.readiness(c, ch.ID) == "ready" {
			return "ready"
		}
	}
	for _, binding := range c.AIMessages.Commands {
		if binding.Enabled && s.readiness(c, binding.CharacterID) == "ready" {
			return "ready"
		}
	}
	return state
}

// Stop persists operator intent before canceling queue, provider work and playback.
func (s *Service) Stop(ctx context.Context) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.cfg.Mutate(func(c *config.Config) error { c.AIMessages.Paused = true; return nil }); err != nil {
		return err
	}
	s.syncLocked(ctx)
	s.cancelLocked(ctx, "operator_stop")
	clog.Info(ctx, "AI speech stopped by operator")
	return nil
}
