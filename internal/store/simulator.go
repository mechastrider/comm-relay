package store

import (
	"database/sql"
	"time"

	"github.com/google/uuid"
	"github.com/muonsoft/errors"
)

// SimulateAchievement records the selected revision without generating qualifying activity.
// Rehearsing a one-time achievement reuses its occurrence, so its history stays unique.
func (s *Store) SimulateAchievement(actor, name, achievementID string, now time.Time) (*AchievementUnlock, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.ensureOpenSessionLocked(now); err != nil {
		return nil, err
	}
	tx, err := s.db.Begin()
	if err != nil {
		return nil, errors.Errorf("begin simulator unlock: %w", err)
	}
	defer func() { _ = tx.Rollback() }()
	def, err := getAchievement(tx, achievementID)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && !def.DeletedAt.IsZero()) {
		return nil, ErrAchievementNotFound
	}
	if err != nil {
		return nil, errors.Errorf("load simulator achievement: %w", err)
	}
	viewerID, _, err := s.upsertIdentityLocked(tx, ChatIdentity{Platform: "simulator", UserID: actor, Username: name, DisplayName: name}, formatTime(now), now)
	if err != nil {
		return nil, err
	}
	session, err := s.openSessionQuerierLocked(tx)
	if err != nil {
		return nil, err
	}
	occurrence := 1
	if def.Revision.Repeatable {
		err = tx.QueryRow("SELECT COALESCE(MAX(occurrence),0)+1 FROM viewer_achievement_unlocks WHERE viewer_id=? AND achievement_id=? AND revision=?", viewerID, def.ID, def.ActiveRevision).Scan(&occurrence)
		if err != nil {
			return nil, errors.Errorf("read simulator occurrence: %w", err)
		}
	}
	unlock := AchievementUnlock{ID: uuid.NewString(), ViewerID: viewerID, SessionID: session, AchievementID: def.ID, Revision: def.ActiveRevision, Occurrence: occurrence, Name: def.Name, Description: def.Description, IconAsset: def.IconAsset, ProgressValue: def.Revision.Target * occurrence, UnlockedAt: now}
	inserted, err := insertAchievementUnlock(tx, unlock, sql.NullString{String: session, Valid: true})
	if err != nil {
		return nil, err
	}
	if !inserted {
		unlock, err = scanAchievementUnlock(tx.QueryRow(`SELECT id, viewer_id, session_id, achievement_id, revision, occurrence, progress_value, name, description, backfilled, unlocked_at
     FROM viewer_achievement_unlocks WHERE viewer_id=? AND achievement_id=? AND revision=? AND occurrence=?`, viewerID, def.ID, def.ActiveRevision, occurrence))
		if err != nil {
			return nil, errors.Errorf("read rehearsed unlock: %w", err)
		}
		unlock.IconAsset = def.IconAsset
	}
	if err := tx.Commit(); err != nil {
		return nil, errors.Errorf("commit simulator unlock: %w", err)
	}
	return &unlock, nil
}
