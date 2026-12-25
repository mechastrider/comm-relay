package aimessage

import (
	"context"
	"slices"
	"time"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
)

// AdmitExternal reserves a streamer reply without creating a viewer.
func (s *Service) AdmitExternal(ctx context.Context, id, target, text string) (Job, error) {
	return s.admit(ctx, "external", id, "local-streamer", "", text, target, "external", "", "", time.Time{}, false)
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
	if s.externalPaused {
		return "", decline(ErrUnavailable, "paused", 0)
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
	if pause != nil {
		s.externalPaused = *pause
	}
	var scene *ExternalScene
	p := &s.show
	if p.ID != "" {
		scene = &ExternalScene{Title: p.Title, Phase: p.Phase, Step: min(p.Index+1, p.Count), Count: p.Count}
	}
	return s.externalStateLocked(), scene, slices.Clone(p.scene.ScriptOnly)
}

func (s *Service) externalStateLocked() string {
	c := s.cfg.Snapshot()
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
