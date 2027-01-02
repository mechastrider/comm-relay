package aimessage

import (
	"context"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/muonsoft/clog"

	"github.com/mechastrider/comm-relay/internal/config"
)

// SceneStatus is private operator state. Only the current public line is broadcast.
type SceneStatus struct {
	Outstanding      int      `json:"outstanding"`
	Reviews          int      `json:"reviews"`
	Playback         int      `json:"playback"`
	Transition       string   `json:"transition,omitempty"`
	TransitionFailed bool     `json:"transition_failed,omitempty"`
	Revision         uint64   `json:"revision"`
	ID               string   `json:"id"`
	Phase            string   `json:"phase"`
	Index            int      `json:"index"`
	Count            int      `json:"count"`
	Title            string   `json:"title"`
	Kind             string   `json:"kind"`
	NextKind         string   `json:"next_kind"`
	Current          string   `json:"current"`
	Next             string   `json:"next"`
	Cast             []string `json:"cast"`
	Viewers          bool     `json:"viewers"`
}

type performance struct {
	SceneStatus
	episode config.Episode
	scene   config.Scene
	takes   map[string]take
	names   map[string]string
	timer   *time.Timer
	episodeMemory
}

type episodeMemory struct {
	sequence  uint64
	performed []sceneTurn
	history   []sceneTurn
}

type sceneTurn struct {
	Order  uint64 `json:"order"`
	Scene  string `json:"scene_id"`
	step   int
	Author string `json:"author"`
	Target string `json:"target,omitempty"`
	Text   string `json:"text"`
	Answer string `json:"answer,omitempty"`
}

func (p *performance) exclusive() bool { return p.ID != "" && p.Phase != "discussion" }

// SceneStatus reports the latest private dock state.
func (s *Service) SceneStatus() SceneStatus {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.statusLocked()
}

type transition struct{ action, id string }

func (s *Service) statusLocked() SceneStatus {
	st := s.show.SceneStatus
	st.TransitionFailed = s.voice.transitionFailed
	if tr := s.voice.pending; tr != nil {
		st.Phase = "draining"
		st.Transition = tr.action
	}
	for _, j := range s.jobs {
		if terminal(j.State) {
			continue
		}
		st.Outstanding++
		if j.State == "review_pending" {
			st.Reviews++
		}
		if j.State == "ready" {
			st.Playback++
		}
	}
	if s.voice.playing.id != "" {
		st.Outstanding++
		st.Playback++
	}
	return st
}

func (s *Service) finishTransitionLocked(ctx context.Context) {
	tr := s.voice.pending
	if tr == nil || s.statusLocked().Outstanding != 0 {
		return
	}
	s.voice.pending = nil
	if err := s.applySceneLocked(ctx, tr.action, tr.id); err != nil {
		s.voice.transitionFailed = true
		s.show.Revision++
		clog.Warn(ctx, "Scene transition failed", "action", tr.action)
	}

}

func (s *Service) prepareScene(id string, play bool) (performance, error) {
	c := s.cfg.Snapshot().AIMessages
	for _, e := range c.Episodes {
		for _, sc := range e.Scenes {
			if sc.ID != id {
				continue
			}
			p := performance{episode: e, scene: sc, takes: map[string]take{}, names: map[string]string{}}
			p.ID = id
			p.Title = e.Title + " / " + sc.Title
			p.Count = len(sc.Cues)
			p.Viewers = true
			for _, ch := range c.Characters {
				if _, ok := sc.Cast[ch.ID]; ok {
					p.names[ch.ID] = ch.Label
					if !slices.Contains(sc.ScriptOnly, ch.ID) {
						p.Cast = append(p.Cast, ch.Label)
					}
				}
			}
			if len(p.names) != len(sc.Cast) {
				return performance{}, ErrInvalid
			}
			if play {
				for _, q := range sc.Cues {
					if q.Kind == "line" {
						t, err := s.loadTake(c, q)
						if err != nil {
							return performance{}, err
						}
						p.takes[q.ID] = t
					}
				}
			}
			return p, nil
		}
	}
	return performance{}, ErrInvalid
}

func (p *performance) describe(i int) string {
	if i >= p.Count {
		return ""
	}
	q := p.scene.Cues[i]
	switch q.Kind {
	case "line":
		return p.names[q.Character] + " · " + q.Text
	case "pause":
		return (time.Duration(q.Millis) * time.Millisecond).String()
	default:
		return q.Hint
	}
}

func (p *performance) nextOrder() uint64 {
	p.sequence++
	return p.sequence
}

func (p *performance) complete() {
	q := p.scene.Cues[p.Index]
	if q.Kind == "line" {
		p.performed = append(p.performed, sceneTurn{Order: p.nextOrder(), Scene: p.ID, step: p.Index, Author: p.names[q.Character], Text: q.Text})
	}
	if q.Kind == "streamer" && q.Text != "" {
		p.performed = append(p.performed, sceneTurn{Order: p.nextOrder(), Scene: p.ID, step: p.Index, Author: "Streamer", Text: q.Text})
	}
	p.Index++
}

func (s *Service) stopCue() {
	if s.show.timer != nil {
		s.show.timer.Stop()
		s.show.timer = nil
	}
	s.show.Revision++
}

func (s *Service) endShow(discuss bool) {
	p := &s.show
	s.stopCue()
	if p.exclusive() {
		s.emit(map[string]any{"type": "scene_end"})
	}
	if !discuss {
		s.storeEpisode()
		*p = performance{SceneStatus: SceneStatus{Revision: p.Revision}}
		return
	}
	p.Phase = "discussion"
	p.Current = ""
	p.Next = ""
}

// runCue starts a whole line on resume, never a partial audio fragment.
func (s *Service) runCue() { s.seekCue(false) }

func (s *Service) seekCue(paused bool) {
	p := &s.show
	s.stopCue()
	if p.Index >= p.Count {
		s.endShow(true)
		return
	}
	s.emit(map[string]any{"type": "scene_hold"})
	p.Kind = p.scene.Cues[p.Index].Kind
	p.NextKind = ""
	if p.Index+1 < p.Count {
		p.NextKind = p.scene.Cues[p.Index+1].Kind
	}
	p.Current = p.describe(p.Index)
	p.Next = p.describe(p.Index + 1)
	if paused {
		p.Phase = "paused"
		return
	}
	q := p.scene.Cues[p.Index]
	if q.Kind == "streamer" || q.Kind == "wait" {
		p.Phase = "waiting"
		return
	}
	p.Phase = "playing"
	d := time.Duration(q.Millis) * time.Millisecond
	if q.Kind == "line" {
		t := p.takes[q.ID]
		pr := t.presentation
		d = t.duration + 150*time.Millisecond
		s.emit(map[string]any{"type": "alert", "scene": true, "source": "ai_message", "kind": "character_reply", "job_id": uuid.NewString(), "expires_at": s.now().Add(d + time.Second).UTC().Format(time.RFC3339Nano), "points": 0, "name": t.name, "character_name": t.name, "text": q.Text, "response_text": q.Text, "image_asset": pr.ImageAsset, "layout": "banner", "image_fit": pr.ImageFit, "image_size_pct": pr.ImageSizePct, "sound_file": q.Audio, "sound_volume": pr.SoundVolume, "duration_ms": d.Milliseconds()})
	}
	rev := p.Revision
	p.timer = time.AfterFunc(d, func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.show.Revision == rev {
			previous := s.show.Phase
			s.show.complete()
			s.runCue()
			if previous != s.show.Phase {
				clog.Info(context.Background(), "Scene advanced", "scene", s.show.ID, "phase", s.show.Phase)
			}
		}
	})
}

// ControlScene conditionally applies one operator action to the current cue.
func (s *Service) ControlScene(ctx context.Context, action, id string, revision uint64) error {
	return s.Transition(ctx, action, id, revision, "")
}

// Transition checks outstanding work and the operator revision under the same lock.
func (s *Service) Transition(ctx context.Context, action, id string, revision uint64, mode string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if revision != s.show.Revision {
		return ErrConflict
	}
	if tr := s.voice.pending; tr != nil {
		switch mode {
		case "back":
			clog.Info(ctx, "Scene transition canceled", "action", tr.action, "phase", s.show.Phase)
			s.voice.pending = nil
			s.show.Revision++
			return nil
		case "cancel":
			action, id = tr.action, tr.id
			s.voice.pending = nil
		default:
			return ErrConflict
		}
	}
	s.voice.transitionFailed = false
	if slices.Contains([]string{"close", "reset", "play", "open"}, action) && s.statusLocked().Outstanding > 0 {
		switch mode {
		case "wait":
			if s.show.exclusive() || (action == "close" && s.show.ID == "") || (action == "reset" && s.show.Phase != "discussion") {
				return ErrConflict
			}
			if action == "play" || action == "open" {
				if _, err := s.prepareScene(id, action == "play"); err != nil {
					return err
				}
			}
			s.voice.pending = &transition{action, id}
			clog.Info(ctx, "Waiting for scene transition", "action", action, "outstanding", s.statusLocked().Outstanding)
			s.show.Revision++
			s.voice.until = time.Time{}
			return nil
		case "cancel":
		default:
			return ErrConflict
		}
	}
	return s.applySceneLocked(ctx, action, id)
}

func (s *Service) applySceneLocked(ctx context.Context, action, id string) error {
	var next performance
	if action == "play" || action == "open" {
		var err error
		next, err = s.prepareScene(id, action == "play")
		if err != nil {
			return err
		}
	}
	p := &s.show
	switch {
	case (action == "play" || action == "open") && !p.exclusive():
		if action == "play" && s.cfg.Snapshot().AIMessages.Paused {
			return ErrUnavailable
		}
		s.cancelLocked(ctx, "scene_started")
		s.storeEpisode()
		next.episodeMemory = s.episodes[next.episode.ID]
		delete(s.episodes, next.episode.ID)
		next.performed = slices.DeleteFunc(next.performed, func(turn sceneTurn) bool { return turn.Scene == next.ID })
		if p.episode.ID == next.episode.ID {
			next.Viewers = p.Viewers
		}
		next.Revision = p.Revision + 1
		*p = next
		if action == "open" {
			for p.Index < p.Count {
				p.complete()
			}
			p.Phase = "discussion"
		} else {
			s.runCue()
		}
	case action == "pause" && p.Phase == "playing":
		s.stopCue()
		p.Phase = "paused"
		s.emit(map[string]any{"type": "scene_hold"})
	case action == "resume" && p.Phase == "paused":
		s.runCue()
	case action == "continue" && p.Phase == "waiting":
		p.complete()
		s.runCue()
	case action == "previous" && p.exclusive() && p.Index > 0:
		p.Index--
		p.performed = slices.DeleteFunc(p.performed, func(turn sceneTurn) bool { return turn.Scene == p.ID && turn.step >= p.Index })
		s.seekCue(p.Phase == "paused")
	case action == "skip" && p.exclusive():
		p.Index++
		s.seekCue(p.Phase == "paused")
	case action == "reset" && p.Phase == "discussion":
		s.cancelLocked(ctx, "episode_reset")
		delete(s.episodes, p.episode.ID)
		p.episodeMemory = episodeMemory{}
		p.Revision++
	case action == "discuss" && p.exclusive():
		s.endShow(true)
	case action == "close" && p.ID != "":
		s.cancelLocked(ctx, "scene_closed")
		s.endShow(false)
	case action == "viewers" && p.Phase == "discussion":
		p.Viewers = !p.Viewers
		p.Revision++
	default:
		return ErrConflict
	}
	clog.Info(ctx, "Scene action", "action", action, "scene", p.ID, "phase", p.Phase)
	return nil
}

func (p *performance) contextFor(id string) map[string]any {
	viewers := p.episode.Viewers
	if viewers == "" {
		viewers = "Participants in the fictional world"
	}
	return map[string]any{"episode": p.episode.Context, "scene": p.scene.Context, "streamer_role": p.episode.Streamer, "viewer_role": viewers, "private_knowledge": p.scene.Cast[id], "cast": p.Cast, "script": slices.Clone(recentTurns(p.performed, 500, 64000)), "discussion": slices.Clone(p.history)}
}

func (p *performance) remember(j *Job) {
	if j.Dialogue == nil || !j.Dialogue.InScene || j.Prepared == nil || p.Phase != "discussion" {
		return
	}
	p.history = append(p.history, sceneTurn{Order: p.nextOrder(), Scene: p.ID, Author: j.Name, Target: p.names[j.TargetID], Text: j.OriginalText, Answer: j.Prepared.DisplayText})
	p.history = recentTurns(p.history, 48, 48000)
}

// Store only public turns. Private notes and timers belong to the active scene.
func (s *Service) storeEpisode() {
	p := &s.show
	if p.ID == "" {
		return
	}
	if s.episodes == nil {
		s.episodes = make(map[string]episodeMemory)
	}
	s.episodes[p.episode.ID] = episodeMemory{sequence: p.sequence, performed: slices.Clone(recentTurns(p.performed, 500, 64000)), history: slices.Clone(p.history)}
}

func recentTurns(turns []sceneTurn, limit, budget int) []sceneTurn {
	for i := len(turns) - 1; i >= 0; i-- {
		t := turns[i]
		budget -= len(t.Text) + len(t.Answer) + len(t.Author) + len(t.Target)
		if budget < 0 || len(turns)-i > limit {
			return turns[i+1:]
		}
	}
	return turns
}
