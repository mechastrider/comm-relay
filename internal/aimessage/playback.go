package aimessage

import (
	"context"
	"slices"
	"time"

	"github.com/muonsoft/clog"

	"github.com/mechastrider/comm-relay/internal/observability"
)

// All playback state is transient and protected by Service.mu.
type playback struct {
	id        string
	host      bool
	ends      time.Time
	awaiting  map[any]bool
	confirmed bool
}

type dialogueQueue struct {
	hostID           string
	cancelHost       context.CancelFunc
	players          map[any]bool
	playing          playback
	until            time.Time
	holding          bool
	tick             time.Time
	pending          *transition
	transitionFailed bool
}

func rank(j *Job) int {
	switch {
	case j.Streamer:
		return 2
	case j.Kind == "character_reply":
		return 3
	case j.Kind == "speech":
		return 4
	case j.Kind == "keyword_reaction":
		return 5
	default:
		return 6
	}
}

func (s *Service) sortPendingLocked() {
	slices.SortStableFunc(s.queue, func(a, b string) int { return rank(s.jobs[a]) - rank(s.jobs[b]) })
}

func (s *Service) hostWaiting() bool {
	for _, id := range s.queue {
		if j := s.jobs[id]; j != nil && j.Streamer && !terminal(j.State) {
			return true
		}
	}
	return false
}

func (s *Service) scheduleLocked(ctx context.Context) {
	if s.paused != "" || s.now().Before(s.backoff) || s.active == "recording" || s.active == "preview" || s.active == "test" {
		return
	}
	if len(s.queue) == 0 {
		return
	}
	parallel := !s.cfg.Snapshot().AIMessages.Dialogue.Disabled
	for i := 0; i < len(s.queue); {
		id := s.queue[i]
		j := s.jobs[id]
		if j == nil || j.State != "queued" {
			s.queue = slices.Delete(s.queue, i, i+1)
			continue
		}
		host := parallel && j.Streamer
		if (host && s.voice.hostID != "") || (!host && s.active != "") || (!parallel && s.voice.hostID != "") {
			i++
			continue
		}
		s.queue = slices.Delete(s.queue, i, i+1)
		work, cancel := context.WithDeadline(ctx, j.ExpiresAt)
		if host {
			s.voice.hostID, s.voice.cancelHost = id, cancel
		} else {
			s.active, s.cancel = id, cancel
		}
		s.workers.Add(1)
		go func() {
			defer s.workers.Done()
			defer cancel()
			s.process(work, id)
			s.mu.Lock()
			defer s.mu.Unlock()
			if host {
				s.voice.hostID, s.voice.cancelHost = "", nil
			} else {
				s.active, s.cancel = "", nil
			}
		}()
	}
}

// Player tracks only clients participating at dispatch, never replaying on reconnect.
func (s *Service) Player(client any, event, id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	v := &s.voice
	p := &v.playing
	switch event {
	case "register":
		if v.players == nil {
			v.players = map[any]bool{}
		}
		v.players[client] = true
		// Reconcile hold state after a reconnect without replaying any audio.
		s.emit(map[string]any{"type": "ai_dialogue", "active": v.holding})
		return
	case "off":
		delete(v.players, client)
		if _, ok := p.awaiting[client]; !ok {
			return
		}
	case "started", "ended", "failed", "canceled":
		started, ok := p.awaiting[client]
		if !ok || id != p.id {
			return
		}
		if event == "started" {
			if !started {
				p.awaiting[client] = true
				if j := s.jobs[id]; j != nil {
					if _, exists := j.StageTimings["playback_start"]; !exists {
						if j.StageTimings == nil {
							j.StageTimings = map[string]int64{}
						}
						j.StageTimings["playback_start"] = s.now().Sub(j.CreatedAt).Milliseconds()
						if err := s.saveLocked(context.Background(), j); err != nil {
							clog.Errorf(context.Background(), "save playback measurement: %w", err)
						}
					}
					p.ends = s.now().Add(time.Duration(j.AudioDurationMS)*time.Millisecond + 5*time.Second)
					clog.Info(context.Background(), "AI playback started", "job_id", id, "elapsed_ms", s.now().Sub(j.CreatedAt).Milliseconds())
				}
			}
			return
		}
		if event == "ended" {
			p.confirmed = true
		}
	default:
		return
	}
	delete(p.awaiting, client)
	observability.Default.RecordAIMessage("playback_" + event)
	if len(p.awaiting) == 0 {
		s.finishPlaybackLocked(p.confirmed)
	}
}

func (s *Service) finishPlaybackLocked(follow bool) {
	v := &s.voice
	d := s.cfg.Snapshot().AIMessages.Dialogue
	if follow && v.playing.host && !d.NoFollowup && !d.Disabled && v.pending == nil {
		seconds := d.Window
		if seconds == 0 {
			seconds = 3
		}
		if s.waitWarningLocked() {
			seconds = 1
		}
		v.until = s.now().Add(time.Duration(seconds) * time.Second)
	}
	v.playing = playback{}
}

func (s *Service) waitWarningLocked() bool {
	n := s.cfg.Snapshot().AIMessages.Dialogue.Warn
	if n == 0 {
		n = 30
	}
	for _, j := range s.jobs {
		if !j.Streamer && rank(j) <= 4 && !terminal(j.State) && j.State != "review_pending" && s.now().Sub(j.CreatedAt) >= time.Duration(n)*time.Second {
			return true
		}
	}
	return false
}

func (s *Service) updateVoiceLocked() {
	v := &s.voice
	now := s.now()
	if v.playing.id != "" && !now.Before(v.playing.ends) {
		estimated := len(v.playing.awaiting) == 0
		clog.Info(context.Background(), "AI playback acknowledgement deadline", "job_id", v.playing.id, "estimated", estimated, "missing", len(v.playing.awaiting))
		if estimated {
			observability.Default.RecordAIMessage("playback_estimated")
		} else {
			observability.Default.RecordAIMessage("playback_timeout")
		}
		s.finishPlaybackLocked(estimated || v.playing.confirmed)
	}
	if v.until.After(now.Add(time.Second)) && s.waitWarningLocked() {
		v.until = now.Add(time.Second)
	}
	hold := v.playing.host || now.Before(v.until)
	if !hold {
		for _, j := range s.jobs {
			if j.Streamer && !terminal(j.State) && j.State != "review_pending" {
				hold = true
				break
			}
		}
	}
	if hold {
		hold = !s.cfg.Snapshot().AIMessages.Dialogue.Disabled
	}
	if v.holding && !v.tick.IsZero() {
		for _, j := range s.jobs {
			if !j.Streamer && rank(j) <= 4 && (j.State == "queued" || j.State == "ready") {
				since := v.tick
				if j.UpdatedAt.After(since) {
					since = j.UpdatedAt
				}
				delta := min(now.Sub(since), 5*time.Minute-j.waitExtension)
				if delta > 0 {
					j.ExpiresAt = j.ExpiresAt.Add(delta)
					j.waitExtension += delta
				}
			}
		}
	}
	v.tick = now
	if hold != v.holding {
		v.holding = hold
		s.emit(map[string]any{"type": "ai_dialogue", "active": hold})
	}
}

func earlier(a, b *Job, disabled bool) bool {
	if disabled {
		return a.UpdatedAt.Before(b.UpdatedAt)
	}
	if rank(a) == rank(b) {
		return a.CreatedAt.Before(b.CreatedAt)
	}
	return rank(a) < rank(b)
}

func (s *Service) dispatchNextLocked(ctx context.Context) (publish func()) {
	v := &s.voice
	if v.playing.id != "" || s.paused != "" {
		return
	}
	var best *Job
	for _, j := range s.jobs {
		if j.State != "ready" || v.holding && !j.Streamer || !s.now().Before(j.ExpiresAt) {
			continue
		}
		if best == nil || earlier(j, best, s.cfg.Snapshot().AIMessages.Dialogue.Disabled) {
			best = j
		}
	}
	if best == nil {
		return
	}
	return s.dispatchLocked(ctx, best)
}

func (s *Service) trackLocked(j *Job) {
	v := &s.voice
	p := playback{id: j.ID, host: j.Streamer, ends: s.now().Add(time.Duration(j.AudioDurationMS) * time.Millisecond), awaiting: map[any]bool{}}
	for player := range v.players {
		p.awaiting[player] = false
	}
	if len(p.awaiting) > 0 {
		p.ends = s.now().Add(5*time.Second + time.Duration(s.cfg.Snapshot().AIMessages.Limits.BannerHoldSeconds)*time.Second)
	}
	v.playing = p
}
