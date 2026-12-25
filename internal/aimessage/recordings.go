package aimessage

import (
	"context"
	"encoding/json"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
)

// RecordingQueue is private profile state. It contains no prompts, keys or media.
type RecordingQueue struct {
	Version  string          `json:"version"`
	Progress string          `json:"progress"`
	Paused   bool            `json:"paused"`
	Reason   string          `json:"reason,omitempty"`
	Items    []RecordingItem `json:"items"`
}

// RecordingItem tracks one cue and the exact inputs queued for synthesis.
type RecordingItem struct {
	ID    string `json:"id"`
	Cue   string `json:"cue"`
	Input string `json:"input"`
	State string `json:"state"`
	Error string `json:"error,omitempty"`
}

// RecordingCommand identifies a scene or cue and the observed queue version.
type RecordingCommand struct {
	Progress string `json:"progress"`
	Action   string `json:"action"`
	ID       string `json:"id"`
	Revision string `json:"revision"`
	Version  string `json:"version"`
}

func (q RecordingQueue) clone() RecordingQueue {
	q.Items = slices.Clone(q.Items)
	return q
}

// Recordings returns a snapshot for the private admin interface.
func (s *Service) Recordings() RecordingQueue {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.recordings.clone()
}

func (s *Service) recordingPath() string { return s.cfg.Path() + ".recordings.json" }

func (s *Service) restoreRecordings() {
	data, err := os.ReadFile(s.recordingPath())
	if os.IsNotExist(err) {
		return
	}
	var q RecordingQueue
	if err != nil || json.Unmarshal(data, &q) != nil {
		clog.Warn(context.Background(), "Cannot read recording queue")
		s.recordings = RecordingQueue{Paused: true, Reason: "storage"}
		return
	}
	for i, item := range q.Items {
		if item.State == "running" {
			q.Items[i].State, q.Items[i].Error = "failed", "interrupted"
		}
		if item.State == "running" || item.State == "queued" {
			q.Paused, q.Reason = true, "restart"
		}
	}
	q.Version = uuid.NewString()
	s.recordings = q
}

// Persist running before contacting TTS. A crash must never replay a paid call.
func (s *Service) persistRecordings(q RecordingQueue) error {
	q.Progress = uuid.NewString()
	path := s.recordingPath()
	data, err := json.Marshal(q)
	if err != nil {
		return errors.Errorf("encode recording queue: %w", err)
	}
	tmp := path + ".tmp"
	if err = os.WriteFile(tmp, data, 0600); err != nil {
		return errors.Errorf("write recording queue: %w", err)
	}
	if err = os.Rename(tmp, path); err != nil {
		return errors.Errorf("replace recording queue: %w", err)
	}
	s.recordings = q
	return nil
}

func recordingInput(c config.AIMessages, q config.Cue, t take) string {
	return fingerprint([]string{t.signature, q.Audio, q.Take, c.TTS.BaseURL, c.TTS.Model, c.TTS.OutputFormat})
}

func (s *Service) addRecordings(q *RecordingQueue, req RecordingCommand) error {
	c := s.cfg.Snapshot().AIMessages
	l := library(c)
	if req.Revision != l.EditRevision && req.Revision != l.Revision {
		return ErrConflict
	}
	if !slices.ContainsFunc(q.Items, func(item RecordingItem) bool {
		return item.State == "running" || item.State == "queued" || item.State == "failed"
	}) {
		*q = RecordingQueue{}
	}
	found := false
	for _, ep := range c.Episodes {
		for _, sc := range ep.Scenes {
			if req.Action == "missing" && sc.ID != req.ID {
				continue
			}
			for _, line := range sc.Cues {
				if line.Kind != "line" || req.Action == "single" && line.ID != req.ID {
					continue
				}
				found = true
				t, err := s.sceneTake(c, line)
				if err == nil && req.Action == "missing" && line.Take == t.signature && line.Audio != "" && overlayassets.FileExists(s.dir, line.Audio) {
					continue
				}
				input := recordingInput(c, line, t)
				index := slices.IndexFunc(q.Items, func(item RecordingItem) bool { return item.Cue == line.ID })
				if index >= 0 {
					existing := q.Items[index]
					if existing.State == "running" || existing.State == "queued" && existing.Input == input {
						continue
					}
					q.Items = slices.Delete(q.Items, index, index+1)
				}
				q.Items = append(q.Items, RecordingItem{ID: uuid.NewString(), Cue: line.ID, Input: input, State: "queued"})
			}
		}
	}
	if !found {
		return ErrInvalid
	}
	return nil
}

// ControlRecordings applies and persists a single operator decision.
func (s *Service) ControlRecordings(ctx context.Context, req RecordingCommand) (RecordingQueue, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	q := s.recordings.clone()
	if req.Version != q.Version {
		return RecordingQueue{}, ErrConflict
	}
	switch req.Action {
	case "single", "missing":
		if err := s.addRecordings(&q, req); err != nil {
			return RecordingQueue{}, err
		}
	case "pause":
		if !slices.ContainsFunc(q.Items, func(item RecordingItem) bool { return item.State == "queued" }) {
			return RecordingQueue{}, ErrConflict
		}
		q.Paused = true
	case "resume":
		q.Paused, q.Reason = false, ""
	case "cancel":
		for i, item := range q.Items {
			if item.State == "queued" {
				q.Items[i].State = "canceled"
			}
		}
		q.Paused, q.Reason = false, ""
	case "retry":
		// Never retry an additional failure that arrived since the operator
		// reviewed the list of potentially chargeable requests.
		if req.Progress != q.Progress {
			return RecordingQueue{}, ErrConflict
		}
		for i, item := range q.Items {
			if item.State == "failed" {
				q.Items[i].State, q.Items[i].Error = "queued", ""
				q.Items[i].ID = uuid.NewString()
			}
		}
		q.Paused, q.Reason = false, ""
	case "dismiss":
		for _, item := range q.Items {
			if item.State == "queued" || item.State == "running" {
				return RecordingQueue{}, ErrConflict
			}
		}
		q = RecordingQueue{}
	default:
		return RecordingQueue{}, ErrInvalid
	}
	// Only competing operator commands invalidate controls. Worker progress
	// between polls must not prevent a pause or cancel.
	q.Version = uuid.NewString()
	if err := s.persistRecordings(q); err != nil {
		return RecordingQueue{}, err
	}
	clog.Info(ctx, "Recording queue action", "action", req.Action, "items", len(q.Items))
	return s.recordings.clone(), nil
}

func (s *Service) startRecordingLocked(ctx context.Context) {
	if s.voice.hostID != "" || s.active != "" || len(s.queue) > 0 || s.show.exclusive() || s.recordings.Paused || ctx.Err() != nil {
		return
	}
	i := slices.IndexFunc(s.recordings.Items, func(item RecordingItem) bool { return item.State == "queued" })
	if i < 0 {
		return
	}
	q := s.recordings.clone()
	if s.paused != "" && s.paused != "configuration" || s.now().Before(s.backoff) {
		q.Paused, q.Reason = true, "provider"
	} else {
		q.Items[i].State = "running"
	}
	if err := s.persistRecordings(q); err != nil {
		s.recordings.Paused, s.recordings.Reason = true, "storage"
		s.recordings.Progress = uuid.NewString()
		clog.Errorf(ctx, "persist recording before dispatch: %w", err)
		return
	}
	if q.Paused {
		return
	}
	work, cancel := context.WithTimeout(ctx, 120*time.Second)
	s.active, s.cancel = "recording", cancel
	s.workers.Add(1)
	go func(item RecordingItem) {
		defer s.workers.Done()
		defer cancel()
		err := s.generateRecording(work, item)
		if err != nil && work.Err() != nil {
			err = work.Err()
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		s.active, s.cancel = "", nil
		s.finishRecordingLocked(ctx, item.ID, err)
	}(q.Items[i])
}

func (s *Service) generateRecording(ctx context.Context, item RecordingItem) error {
	c := s.cfg.Snapshot().AIMessages
	q := findLine(c, item.Cue)
	if q == nil {
		return ErrConflict
	}
	t, err := s.sceneTake(c, *q)
	if recordingInput(c, *q, t) != item.Input {
		return ErrConflict
	}
	if err != nil || !validText(q.Text, c.Limits.SpeechMaxChars) {
		return ErrInvalid
	}
	return s.recordTake(ctx, c, *q, t, func(next config.Config) bool {
		line := findLine(next.AIMessages, item.Cue)
		if line == nil {
			return false
		}
		actual, resolveErr := s.sceneTake(next.AIMessages, *line)
		return resolveErr == nil && recordingInput(next.AIMessages, *line, actual) == item.Input
	})
}

func (s *Service) finishRecordingLocked(ctx context.Context, id string, err error) {
	q := s.recordings.clone()
	for i, item := range q.Items {
		if item.ID != id {
			continue
		}
		item.State = "done"
		if err != nil {
			item.State, item.Error = "failed", "recordingError"
			switch {
			case errors.Is(err, ErrConflict):
				item.State, item.Error = "skipped", "changed"
			case errors.Is(err, ErrInvalid):
			case errors.Is(err, context.Canceled):
				item.Error = "interrupted"
				q.Paused, q.Reason = true, "interrupted"
			default:
				pe, ok := errors.As[*ProviderError](err)
				if !ok || pe.Pause || pe.RetryAfter > 0 || !strings.HasPrefix(pe.Code, "http_4") {
					q.Paused, q.Reason = true, "provider"
				}
				if ok {
					item.Error = pe.Code
				}
			}
			clog.Warn(ctx, "Recording not completed", "cue", item.Cue, "reason", item.Error)
		}
		q.Items[i] = item
		break
	}
	if saveErr := s.persistRecordings(q); saveErr != nil {
		q.Paused, q.Reason = true, "storage"
		q.Version = uuid.NewString()
		s.recordings = q
		clog.Errorf(ctx, "save recording progress: %w", saveErr)
	}
}

// Invalidate pending inputs on save even when the queue is paused. The
// active request checks its own input again before committing the take.
func (s *Service) invalidateRecordings() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.recordings.Items) == 0 {
		return
	}
	c := s.cfg.Snapshot().AIMessages
	q := s.recordings.clone()
	changed := false
	for i, item := range q.Items {
		if item.State != "queued" && item.State != "failed" {
			continue
		}
		if line := findLine(c, item.Cue); line != nil {
			candidate, _ := s.sceneTake(c, *line)
			if recordingInput(c, *line, candidate) == item.Input {
				continue
			}
		}
		q.Items[i].State, q.Items[i].Error = "skipped", "changed"
		changed = true
	}
	if changed {
		if err := s.persistRecordings(q); err != nil {
			clog.Errorf(context.Background(), "invalidate edited recordings: %w", err)
		}
	}
}
