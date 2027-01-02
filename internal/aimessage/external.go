package aimessage

import (
	"context"
	"slices"
	"time"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/observability"
)

// AdmitExternal reserves a streamer reply without creating a viewer.
func (s *Service) AdmitExternal(ctx context.Context, id, target, text string) (Job, error) {
	decision, err := s.DecideExternal(ctx, id, target, text)
	return decision.Job, err
}

// ExternalDecision pairs the job with the scene phase and known character at admission.
type ExternalDecision struct {
	Job         Job
	Phase       string
	CharacterID string
}

// DecideExternal resolves admission and its diagnostics before releasing the scene lock.
func (s *Service) DecideExternal(ctx context.Context, id, target, text string) (ExternalDecision, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.syncLocked(ctx)
	c := s.cfg.Snapshot()
	decision := ExternalDecision{Phase: s.show.Phase}
	for _, ch := range c.AIMessages.Characters {
		if ch.ID == target {
			decision.CharacterID = ch.ID
			break
		}
	}
	job, err := s.admitLocked(ctx, c, "external", id, "local-streamer", "", text, target, "external", "", "", time.Time{}, false)
	decision.Job = job
	return decision, err
}

func (s *Service) checkExternal(ctx context.Context, c config.Config, id, target, fingerprint string, now time.Time) (string, error) {
	e := c.AIMessages.External
	if !e.Enabled {
		return "", decline(ErrUnavailable, "integration_disabled", 0)
	}
	prior, hash, count, oldest, last, err := s.db.ExternalAdmission(ctx, "external:"+id, now)
	if err != nil {
		return "", err
	}
	if prior != "" {
		if fingerprint != hash {
			return "", decline(ErrConflict, "request_conflict", 0)
		}
		return prior, nil
	}
	if reason := s.externalBlockLocked(c); reason != "" {
		if reason == "scene_busy" {
			metric := reason
			if s.voice.pending != nil {
				metric = "scene_closing"
			}
			observability.Default.RecordAIMessage(metric)
		}
		return "", decline(ErrUnavailable, reason, 0)
	}
	if !slices.ContainsFunc(c.AIMessages.Characters, func(ch config.AICharacter) bool { return ch.ID == target && ch.External != nil && ch.External.Enabled }) {
		return "", decline(ErrInvalid, "character_unavailable", 0)
	}
	if wait := last.Add(time.Duration(e.Cooldown) * time.Second).Sub(now); wait > 0 {
		return "", decline(ErrConflict, "cooldown", wait)
	}
	if count >= e.Hourly {
		return "", decline(ErrConflict, "hourly_limit", oldest.Add(time.Hour).Sub(now))
	}
	return "", nil
}

func (s *Service) enqueueStreamer(id string) {
	i := 0
	for i < len(s.queue) && s.jobs[s.queue[i]] != nil && s.jobs[s.queue[i]].Streamer {
		i++
	}
	s.queue = slices.Insert(s.queue, i, id)
}

// ExternalScene excludes private lines, hints, cast and prompt content.
type ExternalScene struct {
	Title string `json:"title"`
	Phase string `json:"phase"`
	Step  int    `json:"step"`
	Count int    `json:"count"`
}

// ExternalState snapshots admission and catalogue restrictions under the scene lock.
func (s *Service) ExternalState(pause *bool) (string, *ExternalScene, []string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	previous := s.externalPaused
	if pause != nil {
		s.externalPaused = *pause
	}
	state := s.externalStateLocked()
	if previous != s.externalPaused {
		clog.Info(context.Background(), "External voice pause changed", "source", "external-control", "previous_paused", previous, "paused", s.externalPaused, "state", state, "phase", s.show.Phase)
	}
	var scene *ExternalScene
	p := &s.show
	if p.ID != "" {
		scene = &ExternalScene{Title: p.Title, Phase: p.Phase, Step: min(p.Index+1, p.Count), Count: p.Count}
	}
	return state, scene, slices.Clone(p.scene.ScriptOnly)
}

func (s *Service) externalBlockLocked(c config.Config) string {
	if !c.AIMessages.External.Enabled {
		return "disabled"
	}
	if s.externalPaused {
		return "external_paused"
	}
	if c.AIMessages.Paused {
		return "paused"
	}
	if s.show.exclusive() || s.voice.pending != nil {
		return "scene_busy"
	}
	return ""
}

func (s *Service) externalStateLocked() string {
	c := s.cfg.Snapshot()
	if reason := s.externalBlockLocked(c); reason != "" {
		return reason
	}
	if s.paused != "" {
		return "not_configured"
	}
	if s.backoff.After(s.now()) {
		return "provider_backoff"
	}
	for _, ch := range c.AIMessages.Characters {
		if ch.External != nil && ch.External.Enabled {
			switch s.readiness(c, ch.ID) {
			case "ready":
				return "ready"
			case "character_not_configured":
				continue
			default:
				return "not_configured"
			}
		}
	}
	return "no_characters"
}

// AdmissionWaitMS reports the suggested delay for a refused request.
func AdmissionWaitMS(err error) int {
	if a, ok := errors.As[*admissionError](err); ok {
		return a.waitSeconds * 1000
	}
	return 0
}

// OperatorFeedback is only available to local control requests.
func (s *Service) OperatorFeedback() map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	var last *Job
	hints := map[string]any{}
	waiting := 0
	for _, j := range s.jobs {
		if j.Streamer && (last == nil || j.CreatedAt.After(last.CreatedAt) || (j.CreatedAt.Equal(last.CreatedAt) && j.ID > last.ID)) {
			last = j
		}
		if !j.Streamer && !terminal(j.State) && rank(j) <= 4 {
			waiting++
		}
		if j.State != "dispatched" || j.Keyword == nil {
			continue
		}
		for _, candidate := range j.Candidates {
			if candidate.RuleID == j.Keyword.ID && len(candidate.Ranges) > 0 {
				hints[j.Platform+"\x00"+j.MessageID] = map[string]any{"ranges": candidate.Ranges, "label": j.CharacterName + " · " + candidate.Name}
			}
		}
	}
	out := map[string]any{"hints": hints, "active": s.voice.holding, "waiting": waiting, "warning": s.waitWarningLocked()}
	if last != nil && (last.State == "rejected" || last.State == "failed" || last.State == "canceled" || last.State == "review_pending") {
		out["notice"] = map[string]any{"id": last.ID, "revision": last.Revision, "state": last.State, "stage": last.ModerationStage, "reason": last.Reason, "code": last.ErrorCode, "character": last.CharacterName, "target": last.TargetID}
	}
	return out
}
