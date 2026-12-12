package store

import (
	"database/sql"
	"time"

	"github.com/google/uuid"
	"github.com/muonsoft/errors"
)

// ErrSimulatorMerged protects shared progress from a single-actor reset.
var ErrSimulatorMerged = errors.New("simulator actor shares a viewer")

// ResetSimulatorViewer preserves the identity and preferences of one test actor.
func (s *Store) ResetSimulatorViewer(actor string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.simulation || actor == "" {
		return errors.New("simulator viewer required")
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	var id string
	err = tx.QueryRow("SELECT viewer_id FROM viewer_identities WHERE platform='simulator' AND user_id=?", actor).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	var count int
	if err = tx.QueryRow("SELECT COUNT(*) FROM viewer_identities WHERE viewer_id=?", id).Scan(&count); err != nil {
		return err
	}
	if count != 1 {
		return ErrSimulatorMerged
	}
	for _, query := range []string{
		"DELETE FROM host_greetings WHERE viewer_id=?",
		"DELETE FROM viewer_session_stats WHERE viewer_id=?",
		"DELETE FROM viewer_day_stats WHERE viewer_id=?",
		"DELETE FROM viewer_achievement_unlocks WHERE viewer_id=?",
		"DELETE FROM viewer_level_events WHERE viewer_id=?",
		"DELETE FROM character_reply_facts WHERE viewer_id=?",
		"DELETE FROM ai_response_facts WHERE viewer_id=?",
		"DELETE FROM interaction_events WHERE viewer_id=?",
		"DELETE FROM viewer_contracts WHERE winner_viewer_id=?",
		"UPDATE viewers SET xp=0, message_count=0, first_ordinary_message_at=NULL WHERE id=?",
	} {
		if _, err = tx.Exec(query, id); err != nil {
			return errors.Errorf("reset simulator viewer progress: %w", err)
		}
	}
	return tx.Commit()
}

// ResetSimulation replaces all activity with one fresh session. Catalog and
// profile tables stay intact. Publish the new session ID only after commit.
func (s *Store) ResetSimulation(now time.Time) error {
	s.visibilityMu.Lock()
	defer s.visibilityMu.Unlock()
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.simulation {
		return errors.New("simulation required")
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	_, err = tx.Exec(`DELETE FROM host_greetings;
		DELETE FROM ai_message_jobs;
		DELETE FROM ai_message_dedupe;
		DELETE FROM ai_response_facts;
		DELETE FROM character_reply_facts;
		DELETE FROM viewer_achievement_unlocks;
		DELETE FROM viewer_level_events;
		DELETE FROM interaction_events;
		DELETE FROM viewer_contracts;
		DELETE FROM stream_recaps;
		DELETE FROM viewer_session_stats;
		DELETE FROM viewer_day_stats;
		DELETE FROM viewer_merges;
		DELETE FROM hidden_chat_accounts;
		DELETE FROM viewer_identities;
		DELETE FROM viewers;
		DELETE FROM stream_sessions;`)
	if err != nil {
		return errors.Errorf("clear simulator activity: %w", err)
	}
	id := uuid.NewString()
	if _, err = tx.Exec("INSERT INTO stream_sessions(id,started_at) VALUES (?,?)", id, formatTime(now)); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	s.openSessionID = id
	s.openSessionStartedAt = now
	s.hiddenAccounts = nil
	return nil
}
