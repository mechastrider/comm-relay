package bootstrap

import (
	"database/sql"
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
)

func TestProfileImportAndRestart(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "config.json")
	legacy := []byte(`{"server_port":19234,"youtube":{"oauth":{"client_id":"operator","client_secret":"test-private","refresh_token":"test-private"}},"ai_messages":{"characters":"unsupported experimental format"}}`)
	require.NoError(t, os.WriteFile(path, legacy, 0600))
	opts := Options{ConfigPath: path}
	db, c, err := openProfile(opts)
	require.NoError(t, err)
	defer func() { _ = db.Close() }()
	v := c.Snapshot()
	require.Equal(t, 19234, v.ServerPort)
	require.Empty(t, v.AIMessages.Characters)
	require.Empty(t, v.YouTube.OAuth.RefreshToken)
	require.Equal(t, "operator", v.YouTube.OAuth.ClientID)
	require.NoFileExists(t, path)
	archive, err := os.ReadFile(filepath.Join(dir, "config.pre-migration.json"))
	require.NoError(t, err)
	require.Equal(t, legacy, archive)
	frame := config.DesktopWindow{Platform: "windows", X: -1200, Y: 80, Width: 1040, Height: 680, Maximized: true}
	require.NoError(t, c.Mutate(func(v *config.Config) error {
		v.DesktopWindow = frame
		v.ServerPort = 19235
		v.AIMessages.Characters = []config.AICharacter{{ID: "hero", Label: "Hero", VoiceID: "voice", DefaultDelivery: "neutral", Images: []config.AIImage{{ID: "hero-image", CommandID: "picture"}}}}
		return nil
	}))
	require.NoError(t, db.Close())
	// Replay the filesystem state between the SQLite commit and archive rename.
	raw, err := sql.Open("sqlite", filepath.Join(dir, "comm-relay.db"))
	require.NoError(t, err)
	_, err = raw.Exec("UPDATE profile_revision SET archive_pending=1")
	require.NoError(t, err)
	require.NoError(t, raw.Close())
	require.NoError(t, os.WriteFile(path, legacy, 0600))
	db, c, err = openProfile(opts)
	require.NoError(t, err)
	defer func() { _ = db.Close() }()
	v = c.Snapshot()
	require.Equal(t, frame, v.DesktopWindow)
	require.Equal(t, 19235, v.ServerPort)
	require.Equal(t, "hero-image", v.AIMessages.Characters[0].Images[0].ID)
}
func TestProfileRejectsFutureDatabaseBeforeInitialization(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "comm-relay.db")
	db, err := sql.Open("sqlite", path)
	require.NoError(t, err)
	_, err = db.Exec("CREATE TABLE goose_db_version(version_id INTEGER,is_applied INTEGER); INSERT INTO goose_db_version VALUES(500,1)")
	require.NoError(t, err)
	require.NoError(t, db.Close())
	before, err := os.ReadFile(path)
	require.NoError(t, err)
	_, _, err = openProfile(Options{ConfigPath: filepath.Join(dir, "config.json")})
	require.ErrorContains(t, err, "unsupported profile schema")
	after, err := os.ReadFile(path)
	require.NoError(t, err)
	require.Equal(t, before, after)
}

func TestUpgradePreservesExistingDatabaseSnapshot(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "comm-relay.db")
	old, err := sql.Open("sqlite", path)
	require.NoError(t, err)
	_, err = old.Exec("CREATE TABLE existing_data(id INTEGER); INSERT INTO existing_data VALUES(71)")
	require.NoError(t, err)
	require.NoError(t, old.Close())
	db, _, err := openProfile(Options{ConfigPath: filepath.Join(dir, "config.json")})
	require.NoError(t, err)
	require.NoError(t, db.Close())
	backups, err := filepath.Glob(filepath.Join(dir, "comm-relay.pre-migration-*.db"))
	require.NoError(t, err)
	require.Len(t, backups, 1)
	snapshot, err := sql.Open("sqlite", backups[0])
	require.NoError(t, err)
	defer func() { _ = snapshot.Close() }()
	var id int
	require.NoError(t, snapshot.QueryRow("SELECT id FROM existing_data").Scan(&id))
	require.Equal(t, 71, id)
}
