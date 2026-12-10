package store

import (
	"database/sql"
	"path/filepath"
	"testing"

	"github.com/pressly/goose/v3"
	"github.com/stretchr/testify/require"
)

func TestCharacterAchievementMigrationPreservesUnlockHistory(t *testing.T) {
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "profile.db"))
	require.NoError(t, err)
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { require.NoError(t, db.Close()) })
	goose.SetBaseFS(embedMigrations)
	require.NoError(t, goose.SetDialect("sqlite3"))
	_, err = db.Exec("PRAGMA foreign_keys=ON")
	require.NoError(t, err)
	require.NoError(t, goose.UpTo(db, "migrations", 33))
	_, err = db.Exec(`INSERT INTO viewers(id,last_seen_at,created_at) VALUES('viewer','now','now');
 INSERT INTO achievement_definitions(id,name,active_revision,created_at,updated_at) VALUES('award','Renamed',1,'now','now');
 INSERT INTO achievement_revisions(achievement_id,revision,metric,target,created_at) VALUES('award',1,'message_count',2,'now');
 INSERT INTO viewer_achievement_unlocks(id,viewer_id,achievement_id,revision,occurrence,progress_value,name,description,unlocked_at) VALUES('unlock','viewer','award',1,1,2,'Original','Original description','then')`)
	require.NoError(t, err)
	for _, version := range []int64{34, 33, 34} {
		if version == 33 {
			require.NoError(t, goose.DownTo(db, "migrations", version))
		} else {
			require.NoError(t, goose.UpTo(db, "migrations", version))
		}
		var name string
		require.NoError(t, db.QueryRow("SELECT name FROM viewer_achievement_unlocks WHERE id='unlock' AND progress_value=2 AND unlocked_at='then'").Scan(&name))
		require.Equal(t, "Original", name)
		var violations int
		require.NoError(t, db.QueryRow("SELECT count(*) FROM pragma_foreign_key_check").Scan(&violations))
		require.Zero(t, violations)
	}
}
