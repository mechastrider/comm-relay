-- +goose Up
CREATE TABLE profile_revision (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, archive_pending INTEGER NOT NULL DEFAULT 0);
INSERT INTO profile_revision (id,revision) VALUES(1,0);
CREATE TABLE profile_settings (section TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE profile_characters (id TEXT PRIMARY KEY, position INTEGER NOT NULL, value TEXT NOT NULL);
CREATE TABLE profile_character_images (character_id TEXT NOT NULL REFERENCES profile_characters(id) ON DELETE CASCADE, position INTEGER NOT NULL, value TEXT NOT NULL, PRIMARY KEY(character_id,position));
CREATE TABLE profile_character_commands (trigger TEXT PRIMARY KEY, character_id TEXT NOT NULL REFERENCES profile_characters(id), position INTEGER NOT NULL, enabled BOOLEAN NOT NULL);

CREATE TABLE provider_key_bindings (slot TEXT PRIMARY KEY, endpoint TEXT NOT NULL);

-- +goose Down
DROP TABLE provider_key_bindings;
DROP TABLE profile_character_commands;
DROP TABLE profile_character_images;
DROP TABLE profile_characters;
DROP TABLE profile_settings;
DROP TABLE profile_revision;
