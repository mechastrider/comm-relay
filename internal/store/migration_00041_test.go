package store

import (
	"database/sql"
	"path/filepath"
	"testing"

	"github.com/pressly/goose/v3"
	"github.com/stretchr/testify/require"
)

func TestCollectionMigrationPreservesUnlocks(t *testing.T) {
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "upgrade.db"))
	require.NoError(t, err)
	t.Cleanup(func() { require.NoError(t, db.Close()) })
	goose.SetBaseFS(embedMigrations)
	require.NoError(t, goose.SetDialect("sqlite3"))
	require.NoError(t, goose.UpTo(db, "migrations", 40))
	_, err = db.Exec(`PRAGMA foreign_keys=ON;
 INSERT INTO viewers(id,last_seen_at,created_at) VALUES('viewer','now','now');
 INSERT INTO achievement_definitions(id,name,active_revision,created_at,updated_at) VALUES('legacy','Legacy',2,'now','now');
 INSERT INTO achievement_revisions(achievement_id,revision,metric,target,created_at,subject_ids)
 VALUES('legacy',1,'character_reply_count',1,'then','["pilot"]');
 INSERT INTO achievement_revisions(achievement_id,revision,metric,target,created_at,character_id,image_id)
 VALUES('legacy',2,'ai_response_count',1,'now','pilot','pose');
 INSERT INTO viewer_achievement_unlocks(id,viewer_id,achievement_id,revision,occurrence,progress_value,name,description,unlocked_at)
 VALUES('original','viewer','legacy',1,1,1,'Original','','then')`)
	require.NoError(t, err)
	require.NoError(t, goose.UpTo(db, "migrations", 41))
	require.NoError(t, goose.DownTo(db, "migrations", 40))
	require.NoError(t, goose.UpTo(db, "migrations", 41))
	var name, subjects, image string
	require.NoError(t, db.QueryRow(`SELECT u.name,r.subject_ids,current.image_id FROM viewer_achievement_unlocks u
 JOIN achievement_revisions r ON r.achievement_id=u.achievement_id AND r.revision=u.revision
 JOIN achievement_revisions current ON current.achievement_id=u.achievement_id AND current.revision=2
 WHERE u.id='original'`).Scan(&name, &subjects, &image))
	require.Equal(t, "Original", name)
	require.Equal(t, `["pilot"]`, subjects)
	require.Equal(t, "pose", image)
}
