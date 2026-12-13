package store

import (
	"os"
	"path/filepath"

	"github.com/muonsoft/errors"
)

// PrepareSimulation backs up a pre-existing standalone simulator before the
// first settings refresh. New profiles have no independent catalog to preserve.
func (s *Store) PrepareSimulation(existing bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	var ready bool
	if err := s.db.QueryRow("SELECT EXISTS(SELECT 1 FROM store_bootstrap WHERE key='simulation_refresh')").Scan(&ready); err != nil {
		return err
	}
	if ready {
		s.simulation = true
		return nil
	}
	if existing {
		file, err := os.CreateTemp(filepath.Dir(s.path), "before-simulation-refresh-*.db")
		if err != nil {
			return err
		}
		if err = file.Close(); err != nil {
			return err
		}
		if err = SnapshotDatabase(s.path, file.Name()); err != nil {
			_ = os.Remove(file.Name())
			return errors.Errorf("back up simulator profile: %w", err)
		}
	}
	_, err := s.db.Exec("INSERT INTO store_bootstrap(key,value) VALUES ('simulation_refresh','1')")
	s.simulation = err == nil
	return err
}

// RefreshSimulationContent copies only operator-owned tables into a locked child
// profile before startup. Never attach the parent's credentials or activity.
func (s *Store) RefreshSimulationContent(path string) error {
	uri, err := readOnlyURI(path)
	if err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	// The store uses a single SQLite connection. Detach after commit or rollback.
	if _, err = s.db.Exec("ATTACH DATABASE ? AS live", uri); err != nil {
		return err
	}
	defer func() { _, _ = s.db.Exec("DETACH DATABASE live") }()
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	var version int
	if err = tx.QueryRow("SELECT MAX(version_id) FROM live.goose_db_version WHERE is_applied=1").Scan(&version); err != nil {
		return err
	}
	if version != supportedProfileVersion {
		return errors.New("open the ordinary profile with this version before simulating")
	}
	// Replacing a revision must preserve any simulator unlocks referencing it.
	_, err = tx.Exec(`PRAGMA defer_foreign_keys=ON;
		DELETE FROM profile_character_commands;
		DELETE FROM profile_characters;
		DELETE FROM profile_settings;
		DELETE FROM commands;
		DELETE FROM award_types;
		DELETE FROM greeting_definitions;
		DELETE FROM progression_levels;
		DELETE FROM progression_alert_settings;
		UPDATE achievement_definitions SET enabled=0, deleted_at=COALESCE(deleted_at, strftime('%Y-%m-%dT%H:%M:%SZ','now'))
			WHERE id NOT IN (SELECT id FROM live.achievement_definitions);
		UPDATE profile_revision SET revision=revision+1 WHERE id=1;`)
	if err != nil {
		return err
	}
	for _, table := range []string{
		"profile_settings", "profile_characters", "profile_character_images", "profile_character_commands",
		"award_types", "commands", "command_aliases", "greeting_definitions",
		"progression_levels", "progression_alert_settings", "achievement_definitions", "achievement_revisions",
	} {
		if _, err = tx.Exec("INSERT OR REPLACE INTO main." + table + " SELECT * FROM live." + table); err != nil {
			return errors.Errorf("refresh simulation table %s: %w", table, err)
		}
	}
	return tx.Commit()
}

// CatalogMedia returns media referenced by the catalog, excluding viewer avatars.
func (s *Store) CatalogMedia() ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.db.Query(`SELECT image_asset FROM commands UNION SELECT sound_file FROM commands
		UNION SELECT image_asset FROM award_types UNION SELECT sound_file FROM award_types
		UNION SELECT image_asset FROM greeting_definitions UNION SELECT sound_file FROM greeting_definitions
		UNION SELECT icon_asset FROM achievement_definitions WHERE deleted_at IS NULL`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	var names []string
	for rows.Next() {
		var name *string
		if err = rows.Scan(&name); err != nil {
			return nil, err
		}
		if name != nil && *name != "" {
			names = append(names, *name)
		}
	}
	return names, rows.Err()
}
