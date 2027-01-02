package aimessage

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"log/slog"

	"slices"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/observability"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
	"github.com/mechastrider/comm-relay/internal/store"
)

// Service owns serialized state transitions; provider work never holds its mutex.
type Service struct {
	streams             map[string]*liveSpeech
	voice               dialogueQueue
	show                performance
	recordings          RecordingQueue
	episodes            map[string]episodeMemory
	externalPaused      bool
	externalEnabled     bool
	aiPaused            bool
	replyProgression    func(context.Context, store.ReplyProgression)
	captureGeneration   uint64
	capture             bool
	admissionStatuses   map[string]PublicStatus
	mu                  sync.Mutex
	cfg                 *config.Store
	db                  *store.Store
	provider            *Provider
	llm                 LanguageModel
	speech              SpeechEngine
	chatContext         func(context.Context, string, string, string, config.AIChatContext) ChatContext
	broadcast           func([]byte)
	dir                 string
	jobs                map[string]*Job
	queue               []string
	cooldowns           map[string]time.Time
	keywordAttempts     []time.Time
	keywordLastDispatch time.Time
	lastAdmission       time.Time
	revision            string
	active              string
	cancel              context.CancelFunc
	paused              string
	backoff             time.Time
	now                 func() time.Time
	workers             sync.WaitGroup
}

// New restores the audit and cancels interrupted jobs without replay.
func New(cfg *config.Store, db *store.Store, broadcast func([]byte), adapters ...Adapters) (*Service, error) {
	s := &Service{cfg: cfg, db: db, provider: NewProvider(), broadcast: broadcast, dir: overlayassets.DirForConfig(cfg.Path()), jobs: map[string]*Job{}, cooldowns: map[string]time.Time{}, now: time.Now}
	s.provider.key = func(profile config.AIProvider, audio bool) string {
		slot := "llm-api-key"
		if audio {
			slot = "tts-api-key"
		}
		if cfg.Credentials == nil || !db.ProviderKeyBound(slot, profile.BaseURL) {
			return ""
		}
		v, _ := cfg.Credentials.Get(cfg.Credentials.ProviderSlot(slot, profile.BaseURL))
		return v
	}
	s.llm, s.speech = s.provider, s.provider
	if len(adapters) > 0 {
		s.chatContext = adapters[0].ChatContext
		s.replyProgression = adapters[0].ReplyProgression
		if adapters[0].LLM != nil {
			s.llm = adapters[0].LLM
		}
		if adapters[0].TTS != nil {
			s.speech = adapters[0].TTS
		}
	}
	if err := s.migrateCharacterImages(); err != nil {
		clog.Errorf(context.Background(), "migrate character images: %w", err)
	}
	records, err := db.AIRecords(context.Background())
	if err != nil {
		s.paused = "storage_error"
		clog.Errorf(context.Background(), "load AI audit: %w", err)
	}
	for _, record := range records {
		var job Job
		if err = json.Unmarshal(record.Payload, &job); err != nil {
			s.paused = "storage_error"
			clog.Errorf(context.Background(), "decode stored AI job: %w", err)
			continue
		}
		if job.Kind == "" {
			job.Kind = "speech"
		}
		s.jobs[job.ID] = &job
		if !terminal(job.State) {
			job.State = "canceled"
			job.ErrorCode = "restart"
			if err = s.saveLocked(context.Background(), &job); err != nil {
				clog.Errorf(context.Background(), "cancel interrupted AI job: %w", err)
			}
		}
	}
	s.restoreRecordings()
	initial := cfg.Snapshot()
	s.revision = configRevision(initial)
	s.externalEnabled, s.aiPaused = initial.AIMessages.External.Enabled, initial.AIMessages.Paused
	if s.paused == "" {
		if err := s.ValidateConfig(cfg.Snapshot()); err != nil {
			s.paused = "configuration"
			clog.Warn(context.Background(), "AI messages paused: check provider credentials and catalog configuration")
		}
	}
	return s, nil
}

// migrateCharacterImages retains legacy command artwork and its presentation
// when the operator later edits or removes the originating command.
func (s *Service) migrateCharacterImages() error {
	cfg := s.cfg.Snapshot()
	changed := cfg.AIMessages.SetCharacterChatNames()
	for i, ch := range cfg.AIMessages.Characters {
		for k, im := range ch.Images {
			if im.Asset != "" || im.CommandID == "" {
				continue
			}
			presentation, err := s.resolve(ch, im)
			if err != nil {
				continue
			}
			im.Asset = presentation.ImageAsset
			im.Style = config.AIImageStyle{Layout: presentation.Layout, ImageFit: presentation.ImageFit, ImageSizePct: presentation.ImageSizePct, SoundVolume: presentation.SoundVolume}
			im.CommandID = ""
			cfg.AIMessages.Characters[i].Images[k] = im
			changed = true
		}
	}
	if changed {
		return s.cfg.Replace(cfg)
	}
	return nil
}

func configRevision(c config.Config) string {
	c.AIMessages.Episodes = nil
	c.AIMessages.ScenePolicy = config.ScenePolicy{}
	data, _ := json.Marshal(c.AIMessages)
	hash := sha256.Sum256(data)
	return hex.EncodeToString(hash[:])
}
func cloneJob(j *Job) Job {
	data, _ := json.Marshal(j)
	var out Job
	if err := json.Unmarshal(data, &out); err != nil {
		return Job{ID: j.ID, State: "failed", ErrorCode: "invalid_record"}
	}
	return out
}
func record(j *Job) (store.AIRecord, error) {
	data, err := json.Marshal(j)
	if err != nil {
		return store.AIRecord{}, errors.Errorf("encode AI job: %w", err)
	}
	return store.AIRecord{Greeting: j.isGreeting(), ViewerID: j.ViewerID, SessionID: j.SessionID, ID: j.ID, Revision: j.Revision, State: j.State, CreatedAt: j.CreatedAt, UpdatedAt: j.UpdatedAt, Payload: data}, nil
}
func (s *Service) saveLocked(ctx context.Context, j *Job) error {
	_, err := s.persistJobLocked(ctx, j, false)
	return err
}
func (s *Service) persistJobLocked(ctx context.Context, j *Job, dispatch bool) (*store.ReplyProgression, error) {
	var result *store.ReplyProgression
	previous := j.Revision
	j.Revision++
	j.UpdatedAt = s.now()
	r, err := record(j)
	if !dispatch && j.State == "dispatched" {
		r.Greeting = false
	}
	if err == nil && dispatch && j.State == "dispatched" && (j.Kind == "character_reply" || j.Kind == "keyword_reaction") && j.Prepared != nil && !j.Streamer && j.ViewerID != "" {
		response := config.ReactionFilter{ResponseType: j.Kind, CharacterID: j.Prepared.CharacterID, ImageID: j.Prepared.ImageID}
		if j.Kind == "keyword_reaction" {
			response.RuleID = j.Prepared.RuleID
		}
		result, err = s.db.DispatchAIResponse(ctx, r, previous, j.Platform, j.MessageID, j.Name, response)
	} else if err == nil {
		err = s.db.UpdateAIRecord(ctx, r, previous)
	}
	if err != nil {
		j.Revision = previous
		if errors.Is(err, store.ErrGreetingReserved) {
			j.State = "canceled"
			j.ErrorCode = "already_greeted"
			if cancelErr := s.saveLocked(ctx, j); cancelErr != nil {
				return nil, cancelErr
			}
			return nil, err
		}
		s.paused = "storage_error"
		if j.State != "failed" {
			s.markFailedLocked(ctx, j, "storage_error", nil)
		} else if j.Failure != nil {
			j.Failure.Queue = "paused"
			j.Failure.WaitSeconds = 0
		}
		return nil, errors.Errorf("persist AI job: %w", err)
	}
	if result != nil {
		if expiry := s.cooldowns[j.ViewerID]; expiry.After(s.cooldowns[result.ViewerID]) {
			s.cooldowns[result.ViewerID] = expiry
		}
		j.ViewerID = result.ViewerID
	}
	s.trimHistoryLocked(ctx)
	s.emitStatus(j)
	observability.Default.RecordAIMessage(j.State)
	clog.Debug(ctx, "AI message transitioned", slog.String("job_id", j.ID), slog.String("state", j.State), slog.String("error_code", j.ErrorCode))
	return result, nil
}

// ValidateConfig performs runtime checks without contacting any paid provider.
func (s *Service) ValidateConfig(c config.Config) error {
	if err := c.Validate(); err != nil {
		return err
	}
	// Allow an existing character named say to keep its route after upgrade.
	isSay := func(binding config.AICommand) bool { return strings.EqualFold(binding.Trigger, "say") }
	if slices.ContainsFunc(c.AIMessages.Commands, isSay) && !slices.ContainsFunc(s.cfg.Snapshot().AIMessages.Commands, isSay) {
		return errors.Errorf("%w: command trigger already in use", ErrInvalid)
	}
	commands, err := s.db.ListCommands()
	if err != nil {
		return err
	}
	for _, cmd := range commands {
		if cmd.Action == store.CommandActionAlert {
			continue
		}
		for _, name := range append([]string{cmd.Trigger}, cmd.Aliases...) {
			if c.AIMessages.Reactions[strings.ToLower(name)].Enabled {
				return errors.Errorf("%w: reaction trigger already in use", ErrInvalid)
			}
		}
		for _, binding := range c.AIMessages.Commands {
			for _, name := range append([]string{cmd.Trigger}, cmd.Aliases...) {
				if strings.EqualFold(binding.Trigger, name) {
					return errors.Errorf("%w: command trigger already in use", ErrInvalid)
				}
			}
		}
	}
	return nil
}
func imageVoice(ch config.AICharacter, im config.AIImage) string {
	voice := ch.VoiceID
	if im.VoiceID != "" {
		voice = im.VoiceID
	}
	return voice
}

func (s *Service) resolve(ch config.AICharacter, im config.AIImage) (Presentation, error) {
	voice := imageVoice(ch, im)
	if im.Asset != "" {
		if !overlayassets.FileExists(s.dir, im.Asset) {
			return Presentation{}, ErrInvalid
		}
		style := im.Style
		if style.Layout == "" {
			style = config.AIImageStyle{Layout: "banner", ImageFit: "contain", ImageSizePct: 100, SoundVolume: 100}
		}
		return Presentation{ImageAsset: im.Asset, Layout: style.Layout, ImageFit: style.ImageFit, ImageSizePct: style.ImageSizePct, SoundVolume: style.SoundVolume, VoiceID: voice}, nil
	}
	cmd, err := s.db.GetCommand(im.CommandID)
	if err != nil {
		return Presentation{}, errors.Errorf("%w: image command missing", ErrInvalid)
	}
	if cmd.Action != store.CommandActionAlert || !overlayassets.FileExists(s.dir, cmd.ImageAsset) {
		return Presentation{}, errors.Errorf("%w: character portrait image is missing", ErrInvalid)
	}
	return Presentation{CommandID: cmd.ID, ImageAsset: cmd.ImageAsset, Layout: cmd.Layout, ImageFit: cmd.ImageFit, ImageSizePct: cmd.ImageSizePct, SoundVolume: cmd.SoundVolume, VoiceID: voice}, nil
}
func (s *Service) presentation(c config.AIMessages, p Prepared) (Presentation, error) {
	for _, ch := range c.Characters {
		if ch.ID == p.CharacterID {
			for _, im := range ch.Images {
				if im.ID == p.ImageID {
					return s.resolve(ch, im)
				}
			}
		}
	}
	return Presentation{}, ErrInvalid
}

// Admit runs local checks and reserves capacity before any provider call.
func (s *Service) Admit(ctx context.Context, platform, messageID, viewerID, name, text string) (Job, error) {
	return s.AdmitInteraction(ctx, platform, messageID, viewerID, name, text, "")
}

// AdmitInteraction reserves one job for viewer speech or an addressed character.
func (s *Service) AdmitInteraction(ctx context.Context, platform, messageID, viewerID, name, text, target string) (Job, error) {
	kind := "speech"
	if target != "" {
		kind = "character_reply"
	}
	return s.admit(ctx, platform, messageID, viewerID, name, text, target, kind, "", "", time.Time{}, false)
}

// AdmitReaction pins the current host and event before queuing any paid work.
func (s *Service) AdmitReaction(ctx context.Context, platform, messageID, viewerID, name, text, event, session string) (Job, error) {
	return s.admit(ctx, platform, messageID, viewerID, name, text, "", "host_reaction", event, session, time.Time{}, false)
}

// AdmitKeyword queues a locally matched ordinary viewer message.
func (s *Service) AdmitKeyword(ctx context.Context, platform, messageID, viewerID, name, text, session string) (Job, error) {
	return s.admit(ctx, platform, messageID, viewerID, name, text, "", "keyword_reaction", "", session, time.Time{}, false)
}

// AdmitLevelVoice schedules a short-lived greeting for one already published level banner.
func (s *Service) AdmitLevelVoice(ctx context.Context, eventID, viewer, name, title string, deadline time.Time) (Job, error) {
	return s.admit(ctx, "progression", eventID, viewer, name, title, "", "host_reaction", "level_up", "", deadline, false)
}

// ForceInteraction retries an operator-selected cooldown refusal.
func (s *Service) ForceInteraction(ctx context.Context, platform, id, viewer, name, text, target string) (Job, error) {
	kind := "speech"
	if target != "" {
		kind = "character_reply"
	}
	return s.admit(ctx, platform, id, viewer, name, text, target, kind, "", "", time.Time{}, true)
}

func (s *Service) admit(ctx context.Context, platform, messageID, viewerID, name, text, target, kind, event, session string, deadline time.Time, force bool) (Job, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.syncLocked(ctx)
	return s.admitLocked(ctx, s.cfg.Snapshot(), platform, messageID, viewerID, name, text, target, kind, event, session, deadline, force)
}

func (s *Service) admitLocked(ctx context.Context, c config.Config, platform, messageID, viewerID, name, text, target, kind, event, session string, deadline time.Time, force bool) (Job, error) {
	now := s.now()
	streamer := kind == "external"
	var fingerprint string
	if streamer {
		kind = "character_reply"
		name = c.AIMessages.External.Name
		hash := sha256.Sum256([]byte(target + "\x00" + text))
		fingerprint = hex.EncodeToString(hash[:])
		previous, err := s.checkExternal(ctx, c, messageID, target, fingerprint, now)
		if err != nil || previous != "" {
			return Job{ID: previous, TargetID: target, State: "duplicate"}, err
		}
	}
	if s.voice.pending != nil {
		observability.Default.RecordAIMessage("scene_closing")
		return Job{}, decline(ErrUnavailable, "scene_closing", 0)
	}
	if s.show.Phase == "discussion" && !s.show.Viewers && kind == "character_reply" && !streamer {
		observability.Default.RecordAIMessage("scene_viewers_disabled")
		return Job{}, decline(ErrUnavailable, "scene_viewers_disabled", 0)
	}
	if s.show.exclusive() {
		observability.Default.RecordAIMessage("scene_busy")
		return Job{}, decline(ErrUnavailable, "scene_busy", 0)
	}
	var candidates []KeywordCandidate
	if kind == "keyword_reaction" {
		candidates = MatchKeywords(text, c.AIMessages.KeywordRules, c.AIMessages.HostID)
		if len(candidates) == 0 {
			return Job{}, decline(ErrUnavailable, "reaction_disabled", 0)
		}
		if reason := s.keywordBlocked(c.AIMessages.Limits, now); reason != "" {
			observability.Default.RecordAIMessage(reason)
			return Job{}, decline(ErrConflict, reason, 0)
		}
		if len(s.queue) > 0 || s.active != "" {
			observability.Default.RecordAIMessage("keyword_busy")
			return Job{}, decline(ErrConflict, "keyword_busy", 0)
		}
		// Retain available performers when a different matching character is unavailable.
		ready := candidates[:0]
		state := "character_not_configured"
		for _, candidate := range candidates {
			state = s.readiness(c, candidate.CharacterID)
			if state == "ready" {
				ready = append(ready, candidate)
			}
		}
		candidates = ready
		if len(candidates) == 0 {
			return Job{}, decline(ErrUnavailable, state, 0)
		}
		target = candidates[0].CharacterID
		event = "keyword"
	} else if event != "" {
		r := c.AIMessages.Reactions[event]
		if (!r.Enabled && event != "level_up") || c.AIMessages.HostID == "" {
			return Job{}, decline(ErrUnavailable, "reaction_disabled", 0)
		}
		target = c.AIMessages.HostID
	} else if kind == "speech" {
		pinned, phrase, err := speechTarget(c.AIMessages, text)
		if err != nil {
			return Job{}, err
		}
		target, text = pinned, phrase
	}
	if !c.AIEnabled() {
		return Job{}, decline(ErrUnavailable, "paused", 0)
	}
	if s.paused != "" {
		return Job{}, decline(ErrUnavailable, s.paused, 0)
	}
	if wait := s.backoff.Sub(now); wait > 0 {
		return Job{}, decline(ErrUnavailable, "provider_backoff", wait)
	}
	if state := s.readiness(c, target); state != "ready" {
		if !streamer && state == "character_not_configured" && target != "" {
			state = "character_unavailable"
		}
		return Job{}, decline(ErrUnavailable, state, 0)
	}
	if viewerID == "" {
		observability.Default.RecordAIMessage("invalid")
		return Job{}, decline(ErrInvalid, "missing_viewer", 0)
	}
	if !validText(text, c.AIMessages.Limits.InputMaxChars) {
		observability.Default.RecordAIMessage("invalid")
		return Job{}, decline(ErrInvalid, "invalid_text", 0)
	}
	if force {
		status, ok := s.admissionStatuses[platform+"\x00"+messageID]
		if !ok || status.configRevision != s.revision || status.Kind != kind || (status.State != "viewer_cooldown" && status.State != "global_interval") {
			return Job{}, decline(ErrConflict, "not_accepted", 0)
		}
	} else if !streamer && kind != "keyword_reaction" {
		if wait := s.cooldowns[viewerID].Sub(now); wait > 0 {
			observability.Default.RecordAIMessage("rate_limited")
			return Job{}, decline(ErrConflict, "viewer_cooldown", wait)
		}
		if wait := s.lastAdmission.Add(time.Duration(c.AIMessages.Limits.GlobalIntervalSeconds) * time.Second).Sub(now); wait > 0 {
			observability.Default.RecordAIMessage("rate_limited")
			return Job{}, decline(ErrConflict, "global_interval", wait)
		}
	}
	s.queue = slices.DeleteFunc(s.queue, func(id string) bool { return s.jobs[id] == nil || s.jobs[id].State != "queued" })
	waiting := len(s.queue)
	// An opportunistic reaction must never consume the last explicit request slot.
	if waiting > 0 {
		if last := s.jobs[s.queue[waiting-1]]; last != nil && last.Kind == "keyword_reaction" {
			waiting--
		}
	}
	if !c.AIMessages.Dialogue.Disabled && s.hostWaiting() {
		waiting--
	}
	if waiting >= c.AIMessages.Limits.QueueCapacity && (!streamer || c.AIMessages.Dialogue.Disabled || s.hostWaiting()) {
		observability.Default.RecordAIMessage("queue_full")
		return Job{}, decline(ErrConflict, "queue_full", 0)
	}
	sourceKey := platform + ":" + messageID
	if messageID == "" {
		sourceKey = "ephemeral:" + uuid.NewString()
	}
	job := &Job{ModerationProfile: c.AIMessages.Moderation.Effective(), Streamer: streamer, Candidates: candidates, Reaction: event, TargetID: target, Kind: kind, ID: uuid.NewString(), Revision: 1, State: "queued", CreatedAt: now, UpdatedAt: now, ExpiresAt: now.Add(time.Duration(c.AIMessages.Limits.LifetimeSeconds) * time.Second), Platform: platform, MessageID: messageID, ViewerID: viewerID, Name: name, OriginalText: text, ConfigRevision: s.revision, StageTimings: map[string]int64{}, Usage: []json.RawMessage{}}
	for _, ch := range c.AIMessages.Characters {
		if ch.ID == target {
			sessionID, err := s.db.CurrentSessionID()
			if err != nil {
				return Job{}, err
			}
			if session != "" && session != sessionID {
				return Job{}, decline(ErrConflict, "session_changed", 0)
			}
			job.SessionID = sessionID
			job.CharacterName = ch.Label
			break
		}
	}
	if len(candidates) > 0 {
		job.TargetID = ""
		job.CharacterName = ""
	}
	if force {
		job.Revision = 2
	}
	if !deadline.IsZero() {
		if !now.Before(deadline) {
			return Job{}, decline(ErrUnavailable, "expired", 0)
		}
		if deadline.Before(job.ExpiresAt) {
			job.ExpiresAt = deadline
		}
	}
	if job.isGreeting() && c.AIMessages.Reactions[event].UseHistory {
		context, err := s.db.GreetingContextBefore(ctx, viewerID, job.SessionID, now)
		if err != nil {
			clog.Errorf(ctx, "load greeting context: %w", err)
		}
		job.ViewerContext = context
	}
	for _, word := range c.AIMessages.Denylist {
		if strings.Contains(unaccented(text), unaccented(word)) {
			job.State = "rejected"
			job.Decision = "reject"
			job.ModerationStage = "denylist"
			job.ReasonCode = "denylist"
			job.Reason = "Matched the operator denylist."
			break
		}
	}
	r, err := record(job)
	if err != nil {
		return Job{}, err
	}
	if streamer {
		r.ExternalJob = &job.ID
		r.Fingerprint = &fingerprint
	}
	if err = s.db.CreateAIRecord(ctx, r, sourceKey); err != nil {
		if errors.Is(err, store.ErrGreetingReserved) {
			return Job{}, decline(ErrConflict, "already_greeted", 0)
		}
		if errors.Is(err, store.ErrAIConflict) {
			return Job{}, decline(ErrConflict, "duplicate_message", 0)
		}
		s.paused = "storage_error"
		return Job{}, err
	}
	delete(s.admissionStatuses, platform+"\x00"+messageID)
	s.jobs[job.ID] = job
	s.trimHistoryLocked(ctx)
	s.emitStatus(job)
	if job.State == "queued" {
		if streamer {
			s.enqueueStreamer(job.ID)
		} else if !c.AIMessages.Dialogue.Disabled {
			s.queue = append(s.queue, job.ID)
			s.sortPendingLocked()
		} else if len(candidates) == 0 && waiting < len(s.queue) {
			s.queue = slices.Insert(s.queue, waiting, job.ID)
		} else {
			s.queue = append(s.queue, job.ID)
		}
	}
	if !streamer && len(candidates) == 0 {
		s.cooldowns[viewerID] = now.Add(time.Duration(c.AIMessages.Limits.ViewerCooldownSeconds) * time.Second)
		s.lastAdmission = now
	}
	if force {
		clog.Info(ctx, "operator accepted cooldown-refused speech", "platform", platform, "message_id", messageID)
	}
	observability.Default.RecordAIMessage("accepted")
	if job.State == "rejected" {
		logRejection(ctx, job, "denylist")
		observability.Default.RecordAIMessage("rejected")
	}
	if streamer {
		s.voice.until = time.Time{}
		s.updateVoiceLocked()
	}
	return cloneJob(job), nil
}

// keywordBlocked checks the shared rolling budget and the interval since dispatch under s.mu.
func (s *Service) keywordBlocked(limits config.AILimits, now time.Time) string {
	for len(s.keywordAttempts) > 0 && !s.keywordAttempts[0].After(now.Add(-time.Hour)) {
		s.keywordAttempts = s.keywordAttempts[1:]
	}
	if len(s.keywordAttempts) >= limits.KeywordRequestsPerHour {
		return "keyword_budget"
	}
	if now.Sub(s.keywordLastDispatch) < time.Duration(limits.KeywordAirPauseSeconds)*time.Second {
		return "keyword_air_pause"
	}
	return ""
}

func (s *Service) syncLocked(ctx context.Context) {
	cfg := s.cfg.Snapshot()
	if s.externalEnabled != cfg.AIMessages.External.Enabled || s.aiPaused != cfg.AIMessages.Paused {
		s.externalEnabled, s.aiPaused = cfg.AIMessages.External.Enabled, cfg.AIMessages.Paused
		clog.Info(ctx, "External dialogue settings changed", "enabled", s.externalEnabled, "ai_paused", s.aiPaused, "external_paused", s.externalPaused, "phase", s.show.Phase)
	}
	if cfg.AIMessages.Paused && s.show.exclusive() {
		clog.Info(ctx, "Scene closed by AI pause", "phase", s.show.Phase)
		s.endShow(false)
	}
	revision := configRevision(cfg)
	if revision == s.revision {
		return
	}
	s.cancelLocked(ctx, "settings_changed")
	s.revision = revision
	s.backoff = time.Time{}
	if s.paused == "configuration" {
		s.paused = ""
	}
}
func (s *Service) cancelLocked(ctx context.Context, reason string) {
	// Scene transitions silence live output. Offline recording has no output.
	if s.cancel != nil && (s.active != "recording" || !strings.HasPrefix(reason, "scene_")) {
		s.cancel()
	}
	if s.voice.cancelHost != nil {
		s.voice.cancelHost()
	}
	if tr := s.voice.pending; tr != nil {
		clog.Info(ctx, "Scene transition canceled", "action", tr.action, "phase", s.show.Phase, "reason", reason)
		s.voice.pending = nil
	}
	s.voice.transitionFailed = false
	s.voice.playing = playback{}
	s.voice.until = time.Time{}
	s.queue = nil
	for _, job := range s.jobs {
		if !terminal(job.State) {
			job.State = "canceled"
			job.ErrorCode = reason
			if err := s.saveLocked(ctx, job); err != nil {
				clog.Errorf(ctx, "cancel AI job: %w", err)
			}
		}
	}
	s.emit(map[string]any{"type": "ai_message_cancel", "all": true})
	s.updateVoiceLocked()
}

// CancelAll invalidates pending work and stops AI playback only.
func (s *Service) CancelAll(ctx context.Context, reason string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cancelLocked(ctx, reason)
	if reason == "shutdown" || reason == "new_stream" {
		if s.show.ID != "" {
			clog.Info(ctx, "Scene closed", "phase", s.show.Phase, "reason", reason)
		}
		s.endShow(false)
		s.episodes = nil
	}
}

// Sync applies config revision changes and invalidates stale jobs.
func (s *Service) Sync(ctx context.Context) { s.mu.Lock(); defer s.mu.Unlock(); s.syncLocked(ctx) }
func (s *Service) emit(body any) {
	data, err := json.Marshal(body)
	if err != nil {
		clog.Errorf(context.Background(), "encode AI frame: %w", err)
		return
	}
	if s.broadcast != nil {
		s.broadcast(data)
	}
}

// Run schedules live generation and background recording while keeping maintenance and cancellation responsive.
func (s *Service) Run(ctx context.Context) error {
	ticker := time.NewTicker(250 * time.Millisecond)
	defer ticker.Stop()
	maintenance := time.NewTicker(time.Minute)
	defer maintenance.Stop()
	defer s.workers.Wait()
	for {
		select {
		case <-ctx.Done():
			s.CancelAll(context.Background(), "shutdown")
			return nil
		case <-maintenance.C:
			s.maintain(ctx, false)
		case <-ticker.C:
			s.mu.Lock()
			s.syncLocked(ctx)
			s.updateVoiceLocked()
			s.expireLocked(ctx)
			publish := s.dispatchNextLocked(ctx)
			s.finishTransitionLocked(ctx)
			s.scheduleLocked(ctx)
			s.startRecordingLocked(ctx)
			s.mu.Unlock()
			if publish != nil {
				publish()
			}
		}
	}
}
func (s *Service) expireLocked(ctx context.Context) {
	now := s.now()
	for _, j := range s.jobs {
		if terminal(j.State) {
			continue
		}
		deadline := j.ExpiresAt
		if j.State == "review_pending" && j.ReviewExpiresAt != nil {
			deadline = *j.ReviewExpiresAt
		}
		if !now.Before(deadline) {
			j.State = "expired"
			if s.voice.hostID == j.ID && s.voice.cancelHost != nil {
				s.voice.cancelHost()
			}
			if s.active == j.ID && s.cancel != nil {
				s.cancel()
			}
			if err := s.saveLocked(ctx, j); err != nil {
				clog.Errorf(ctx, "expire AI job: %w", err)
			}
		}
	}
	q := s.queue[:0]
	for _, id := range s.queue {
		if j := s.jobs[id]; j != nil && !terminal(j.State) {
			q = append(q, id)
		}
	}
	s.queue = q
	for k, expiry := range s.cooldowns {
		if !now.Before(expiry) {
			delete(s.cooldowns, k)
		}
	}
}

// Page is a bounded operator-only history response.
type Page struct {
	Capture      bool            `json:"capture"`
	Items        []Job           `json:"items"`
	NextCursor   string          `json:"next_cursor,omitempty"`
	ServiceState string          `json:"service_state"`
	SpeechState  string          `json:"speech_state"`
	Credentials  map[string]bool `json:"credentials"`
}

// List returns recent audit entries without exposing credentials.
func (s *Service) List(ctx context.Context, state, before string, limit int) Page {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.syncLocked(ctx)
	s.expireLocked(ctx)
	c := s.cfg.Snapshot()
	page := Page{Capture: s.capture, Items: []Job{}, ServiceState: "ready", Credentials: map[string]bool{"llm": s.provider.key(c.AIMessages.LLM, false) != "", "tts": s.provider.key(c.AIMessages.TTS, true) != ""}}
	page.SpeechState = s.readiness(c, "")
	if !c.AIEnabled() {
		page.ServiceState = "paused"
	} else if s.paused != "" {
		page.ServiceState = s.paused
	} else if s.now().Before(s.backoff) {
		page.ServiceState = "rate_limited"
	}
	if page.ServiceState == "ready" {
		page.ServiceState = s.availableReadiness(c)
	}
	if page.ServiceState != "ready" {
		page.SpeechState = page.ServiceState
	}
	jobs := make([]*Job, 0, len(s.jobs))
	for _, j := range s.jobs {
		if state == "" || j.State == state {
			jobs = append(jobs, j)
		}
	}
	sort.Slice(jobs, func(i, j int) bool {
		if jobs[i].CreatedAt.Equal(jobs[j].CreatedAt) {
			return jobs[i].ID > jobs[j].ID
		}
		return jobs[i].CreatedAt.After(jobs[j].CreatedAt)
	})
	started := before == ""
	for _, j := range jobs {
		if !started {
			if j.ID == before {
				started = true
			}
			continue
		}
		if len(page.Items) == limit {
			page.NextCursor = page.Items[len(page.Items)-1].ID
			break
		}
		summary := *j
		summary.Dialogue = nil
		summary.Calls = nil
		item := cloneJob(&summary)
		item.Retryable = s.canRetry(j)
		page.Items = append(page.Items, item)
	}
	return page
}
