package store

import (
	"context"
	"time"

	"github.com/muonsoft/errors"
)

// GreetingContext contains only qualitative chat participation signals for the host.
type GreetingContext struct {
	Familiarity string `json:"familiarity"`
	LongBreak   bool   `json:"return_after_long_break"`
}

// GreetingContextBefore excludes the current encounter, including earlier chat on linked accounts.
func (s *Store) GreetingContextBefore(ctx context.Context, viewer, session string, now time.Time) (*GreetingContext, error) {
	const query = `WITH visits AS (
		SELECT s.started_at, COALESCE(v.last_activity_at, v.first_ordinary_message_at, s.started_at) AS seen_at FROM viewer_session_stats v
		JOIN stream_sessions s ON s.id = v.session_id
		WHERE v.viewer_id = ? AND v.message_count > 0 AND s.ended_at IS NOT NULL AND s.id <> ?
	)
	SELECT COUNT(*), COALESCE(julianday(?) - julianday(MIN(started_at)), 0),
	       COALESCE(julianday(?) - julianday(MAX(seen_at)), 0),
	       (SELECT COUNT(*) FROM stream_sessions WHERE ended_at IS NOT NULL AND started_at > (SELECT MAX(started_at) FROM visits) AND id <> ?)
	FROM visits`
	var visits, missed int
	var age, gap float64
	if err := s.db.QueryRowContext(ctx, query, viewer, session, formatTime(now), formatTime(now), session).Scan(&visits, &age, &gap, &missed); err != nil {
		return nil, errors.Errorf("read previous greeting encounters: %w", err)
	}
	familiarity := "first_encounter"
	if visits >= 3 && age >= 14 {
		familiarity = "regular"
	} else if visits > 0 {
		familiarity = "familiar"
	}
	return &GreetingContext{Familiarity: familiarity, LongBreak: gap >= 14 && missed >= 2}, nil
}
