package store

import (
	"database/sql"
	"encoding/json"
	"reflect"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
)

// SaveProfile persists only public settings. Credentials belong to their separate store.
func (s *Store) SaveProfile(cfg config.Config, archivePending bool) error {
	return s.saveProfile(cfg, true, archivePending, nil)
}

// UpdateProfile preserves the catalog on unrelated section updates.
func (s *Store) UpdateProfile(previous, next config.Config, writeCredentials func() error) error {
	catalogChanged := !reflect.DeepEqual(previous.AIMessages.Characters, next.AIMessages.Characters) || !reflect.DeepEqual(previous.AIMessages.Commands, next.AIMessages.Commands)
	return s.saveProfile(next, catalogChanged, false, writeCredentials)
}
func (s *Store) saveProfile(cfg config.Config, catalogChanged, archivePending bool, writeCredentials func() error) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	cfg.Network.SOCKS5.Password = ""
	cfg.YouTube.OAuth = config.YouTubeOAuth{ClientID: cfg.YouTube.OAuth.ClientID}
	characters, commands := cfg.AIMessages.Characters, cfg.AIMessages.Commands
	cfg.AIMessages.Characters = nil
	cfg.AIMessages.Commands = nil
	data, err := json.Marshal(cfg)
	if err != nil {
		return err
	}
	var sections map[string]json.RawMessage
	if err = json.Unmarshal(data, &sections); err != nil {
		return err
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	result, err := tx.Exec("UPDATE profile_revision SET revision=revision+1 WHERE id=1 AND revision=?", s.profileRevision)
	if err != nil {
		return err
	}
	changed, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if changed != 1 {
		return errors.New("profile was updated by another process; reopen the profile")
	}
	if archivePending {
		if _, err = tx.Exec("UPDATE profile_revision SET archive_pending=1 WHERE id=1"); err != nil {
			return err
		}
	}
	for name, value := range sections {
		if _, err = tx.Exec("INSERT INTO profile_settings(section,value) VALUES (?,?) ON CONFLICT(section) DO UPDATE SET value=excluded.value WHERE value<>excluded.value", name, string(value)); err != nil {
			return err
		}
	}
	for slot, endpoint := range map[string]string{"llm-api-key": cfg.AIMessages.LLM.BaseURL, "tts-api-key": cfg.AIMessages.TTS.BaseURL} {
		if _, err = tx.Exec("DELETE FROM provider_key_bindings WHERE slot=? AND endpoint<>?", slot, endpoint); err != nil {
			return err
		}
	}
	if !catalogChanged {
		return s.commitProfile(tx, writeCredentials)
	}
	if _, err = tx.Exec("DELETE FROM profile_character_commands; DELETE FROM profile_characters"); err != nil {
		return err
	}
	for i, c := range characters {
		images := c.Images
		c.Images = nil
		var value []byte
		value, err = json.Marshal(c)
		if err != nil {
			return err
		}
		if _, err = tx.Exec("INSERT INTO profile_characters VALUES (?,?,?)", c.ID, i, string(value)); err != nil {
			return err
		}
		for j, img := range images {
			value, err = json.Marshal(img)
			if err != nil {
				return err
			}
			if _, err = tx.Exec("INSERT INTO profile_character_images VALUES (?,?,?)", c.ID, j, string(value)); err != nil {
				return err
			}
		}
	}
	for i, c := range commands {
		if _, err = tx.Exec("INSERT INTO profile_character_commands VALUES (?,?,?,?)", c.Trigger, c.CharacterID, i, c.Enabled); err != nil {
			return err
		}
	}
	return s.commitProfile(tx, writeCredentials)
}

func (s *Store) commitProfile(tx *sql.Tx, writeCredentials func() error) error {
	if writeCredentials != nil {
		if err := writeCredentials(); err != nil {
			return err
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	s.profileRevision++
	return nil
}

func eachProfileRow(tx *sql.Tx, query string, read func(*sql.Rows) error) error {
	rows, err := tx.Query(query)
	if err != nil {
		return err
	}
	defer func() { _ = rows.Close() }()
	for rows.Next() {
		if err = read(rows); err != nil {
			return err
		}
	}
	return rows.Err()
}

// LoadProfile reconstructs settings and ordered associations in one transaction.
func (s *Store) LoadProfile() (*config.Config, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()
	if err = tx.QueryRow("SELECT revision FROM profile_revision WHERE id=1").Scan(&s.profileRevision); err != nil {
		return nil, err
	}
	sections := map[string]json.RawMessage{}
	err = eachProfileRow(tx, "SELECT section,value FROM profile_settings", func(r *sql.Rows) error {
		var k string
		var v []byte
		if e := r.Scan(&k, &v); e != nil {
			return e
		}
		sections[k] = v
		return nil
	})
	if err != nil || len(sections) == 0 {
		return nil, err
	}
	data, err := json.Marshal(sections)
	if err != nil {
		return nil, err
	}
	cfg := config.Default()
	if err = json.Unmarshal(data, cfg); err != nil {
		return nil, err
	}
	cfg.AIMessages.Characters = []config.AICharacter{}
	indices := map[string]int{}
	err = eachProfileRow(tx, "SELECT value FROM profile_characters ORDER BY position", func(r *sql.Rows) error {
		var b []byte
		var c config.AICharacter
		if e := r.Scan(&b); e != nil {
			return e
		}
		if e := json.Unmarshal(b, &c); e != nil {
			return e
		}
		indices[c.ID] = len(cfg.AIMessages.Characters)
		c.Images = []config.AIImage{}
		cfg.AIMessages.Characters = append(cfg.AIMessages.Characters, c)
		return nil
	})
	if err != nil {
		return nil, err
	}
	err = eachProfileRow(tx, "SELECT character_id,value FROM profile_character_images ORDER BY character_id,position", func(r *sql.Rows) error {
		var id string
		var b []byte
		var im config.AIImage
		if e := r.Scan(&id, &b); e != nil {
			return e
		}
		if e := json.Unmarshal(b, &im); e != nil {
			return e
		}
		index, ok := indices[id]
		if !ok {
			return errors.New("character image references a missing character")
		}
		c := &cfg.AIMessages.Characters[index]
		c.Images = append(c.Images, im)
		return nil
	})
	if err != nil {
		return nil, err
	}
	err = eachProfileRow(tx, "SELECT trigger,character_id,enabled FROM profile_character_commands ORDER BY position", func(r *sql.Rows) error {
		var c config.AICommand
		if e := r.Scan(&c.Trigger, &c.CharacterID, &c.Enabled); e != nil {
			return e
		}
		cfg.AIMessages.Commands = append(cfg.AIMessages.Commands, c)
		return nil
	})
	if err != nil {
		return nil, err
	}
	return cfg, cfg.Validate()
}

// ProviderKeyBound reports whether the endpoint matches the approved key binding.
func (s *Store) ProviderKeyBound(slot, endpoint string) bool {
	var bound string
	return s.db.QueryRow("SELECT endpoint FROM provider_key_bindings WHERE slot=?", slot).Scan(&bound) == nil && bound == endpoint
}

// BindProviderKey records the endpoint approved for a provider slot.
func (s *Store) BindProviderKey(slot, endpoint string) error {
	_, err := s.db.Exec("INSERT INTO provider_key_bindings VALUES (?,?) ON CONFLICT(slot) DO UPDATE SET endpoint=excluded.endpoint", slot, endpoint)
	return err
}

// ArchivePending reports whether an imported source still needs archiving.
func (s *Store) ArchivePending() (bool, error) {
	var pending bool
	err := s.db.QueryRow("SELECT archive_pending FROM profile_revision WHERE id=1").Scan(&pending)
	return pending, err
}

// FinishArchive marks the post-commit filesystem step as complete.
func (s *Store) FinishArchive() error {
	_, err := s.db.Exec("UPDATE profile_revision SET archive_pending=0 WHERE id=1")
	return err
}
