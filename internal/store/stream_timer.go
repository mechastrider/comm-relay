package store

import (
	"database/sql"
	"time"

	"github.com/muonsoft/errors"
)

var (
	// ErrTimerInput indicates an invalid duration or action for the current state.
	ErrTimerInput = errors.New("invalid stream timer")
	// ErrTimerConflict prevents writes based on an outdated snapshot.
	ErrTimerConflict = errors.New("stream timer changed")
)

// TimerSettings holds the choices inherited by the next session.
type TimerSettings struct {
	Enabled  bool `json:"enabled"`
	Duration int  `json:"duration_minutes"`
}

// StreamTimer tracks the current reminder separately from its base duration.
type StreamTimer struct {
	TimerSettings
	SessionID string     `json:"session_id"`
	Revision  int64      `json:"revision"`
	StartedAt *time.Time `json:"started_at"`
	Deadline  *time.Time `json:"deadline_at"`
}

// TimerAction targets a specific revision of the current session.
type TimerAction struct {
	Action    string `json:"action"`
	SessionID string `json:"session_id"`
	Revision  *int64 `json:"revision"`
	Duration  *int   `json:"duration_minutes,omitempty"`
	Minutes   *int   `json:"minutes,omitempty"`
}

func validDuration(minutes int) bool {
	return minutes > 0 && minutes%5 == 0 && minutes <= int((1<<63-1)/time.Minute)
}

func readTimer(q rowQuerier, id string) (StreamTimer, error) {
	var t StreamTimer
	var start, end sql.NullString
	err := q.QueryRow("SELECT session_id,revision,enabled,duration_minutes,started_at,deadline_at FROM stream_timer WHERE singleton=1").
		Scan(&t.SessionID, &t.Revision, &t.Enabled, &t.Duration, &start, &end)
	if errors.Is(err, sql.ErrNoRows) {
		return StreamTimer{SessionID: id, TimerSettings: TimerSettings{Duration: 120}}, nil
	}
	if err != nil {
		return StreamTimer{}, errors.Errorf("read timer: %w", err)
	}
	if t.SessionID != id || !validDuration(t.Duration) {
		return StreamTimer{}, errors.New("invalid stored timer")
	}
	if t.Enabled {
		a, err := parseTime(start.String)
		if err != nil {
			return StreamTimer{}, err
		}
		b, err := parseTime(end.String)
		if err != nil {
			return StreamTimer{}, err
		}
		if b.Before(a.Add(time.Duration(t.Duration) * time.Minute)) {
			return StreamTimer{}, errors.New("invalid timer deadline")
		}
		t.StartedAt, t.Deadline = &a, &b
	}
	return t, nil
}

// StreamTimer returns the current reminder, including defaults for older profiles.
func (s *Store) StreamTimer() (StreamTimer, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	id, err := s.openSessionLocked()
	if err != nil {
		return StreamTimer{}, err
	}
	return readTimer(s.db, id)
}

func (t *StreamTimer) reset(now time.Time) {
	t.StartedAt, t.Deadline = nil, nil
	if t.Enabled {
		now = now.UTC()
		end := now.Add(time.Duration(t.Duration) * time.Minute)
		t.StartedAt, t.Deadline = &now, &end
	}
}

func saveTimer(tx *sql.Tx, t StreamTimer) error {
	var start, end any
	if t.Enabled {
		if t.Deadline.Year() > 9999 {
			return ErrTimerInput
		}
		start, end = formatTime(*t.StartedAt), formatTime(*t.Deadline)
	}
	_, err := tx.Exec(`INSERT OR REPLACE INTO stream_timer
 (singleton,session_id,revision,enabled,duration_minutes,started_at,deadline_at) VALUES(1,?,?,?,?,?,?)`,
		t.SessionID, t.Revision, t.Enabled, t.Duration, start, end)
	if err != nil {
		return errors.Errorf("save timer: %w", err)
	}
	return nil
}

func (t *StreamTimer) apply(a TimerAction, now time.Time) error {
	if a.Revision == nil || *a.Revision < 0 || a.SessionID == "" {
		return ErrTimerInput
	}
	if t.SessionID != a.SessionID || t.Revision != *a.Revision {
		return ErrTimerConflict
	}
	switch a.Action {
	case "start", "set_duration":
		if a.Duration == nil || !validDuration(*a.Duration) || a.Minutes != nil || t.Enabled != (a.Action == "set_duration") {
			return ErrTimerInput
		}
		if t.Enabled {
			now = *t.StartedAt
		}
		t.Enabled = true
		t.Duration = *a.Duration
		t.reset(now)
	case "extend":
		if !t.Enabled || a.Duration != nil || a.Minutes == nil || (*a.Minutes != 5 && *a.Minutes != 15 && *a.Minutes != 30) {
			return ErrTimerInput
		}
		end := t.Deadline.Add(time.Duration(*a.Minutes) * time.Minute)
		t.Deadline = &end
	case "disable":
		if !t.Enabled || a.Duration != nil || a.Minutes != nil {
			return ErrTimerInput
		}
		t.Enabled = false
		t.reset(now)
	default:
		return ErrTimerInput
	}
	t.Revision++
	return nil
}

// UpdateStreamTimer serializes live edits with both session start paths.
func (s *Store) UpdateStreamTimer(a TimerAction, now time.Time) (StreamTimer, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	tx, err := s.db.Begin()
	if err != nil {
		return StreamTimer{}, err
	}
	defer func() { _ = tx.Rollback() }()
	id, err := s.openSessionQuerierLocked(tx)
	if err != nil {
		return StreamTimer{}, err
	}
	t, err := readTimer(tx, id)
	if err != nil {
		return StreamTimer{}, err
	}
	if err = t.apply(a, now); err != nil {
		return StreamTimer{}, err
	}
	if err = saveTimer(tx, t); err != nil {
		return StreamTimer{}, err
	}
	if err = tx.Commit(); err != nil {
		return StreamTimer{}, err
	}
	return t, nil
}
