package store

import (
	"database/sql"
	"path/filepath"
	"testing"

	"github.com/pressly/goose/v3"
	"github.com/stretchr/testify/require"
)

func TestMigration36RestoresOnlyEvidenceOfDispatchedResponses(t *testing.T) {
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "history.db")+"?_pragma=foreign_keys(1)")
	require.NoError(t, err)
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { require.NoError(t, db.Close()) })
	goose.SetBaseFS(embedMigrations)
	require.NoError(t, goose.SetDialect("sqlite3"))
	require.NoError(t, goose.UpTo(db, "migrations", 35))
	_, err = db.Exec(`INSERT INTO viewers(id,last_seen_at,created_at) VALUES('viewer','now','now');
 INSERT INTO character_reply_facts VALUES('twitch','gone','viewer','jake'),('twitch','a','viewer','fahad');
 INSERT INTO ai_message_jobs(id,revision,state,created_at,updated_at,payload) VALUES
 ('1',1,'dispatched','','','{"kind":"character_reply","platform":"twitch","message_id":"a","viewer_id":"viewer","prepared":{"character_id":"fahad","image_id":"bill"}}'),
 ('2',1,'dispatched','','','{"kind":"keyword_reaction","platform":"twitch","message_id":"b","viewer_id":"viewer","keyword_candidates":[{"rule_id":"unused"}],"prepared":{"rule_id":"selected","character_id":"rom","image_id":"watch"}}'),
 ('3',1,'skipped','','','{"kind":"keyword_reaction","viewer_id":"viewer"}'),
 ('4',1,'dispatched','','','{"kind":"speech","viewer_id":"viewer"}'),
 ('first-caller-job',1,'dispatched','2026-01-02','2026-01-02','{"kind":"character_reply","platform":"twitch","message_id":"first","viewer_id":"twitch:alice","prepared":{"character_id":"pilot","image_id":"wave"}}'),
 ('5',1,'dispatched','','','{"kind":"keyword_reaction","platform":"twitch","message_id":"c","viewer_id":"viewer","keyword":{"id":"legacy"},"prepared":{"character_id":"rom","image_id":"watch"}}');`)
	require.NoError(t, err)
	require.NoError(t, goose.UpTo(db, "migrations", 36))
	var firstCaller string
	require.NoError(t, db.QueryRow(`SELECT i.user_id FROM ai_response_facts f JOIN viewer_identities i ON i.viewer_id=f.viewer_id WHERE f.message_id='first' AND f.image_id='wave'`).Scan(&firstCaller))
	require.Equal(t, "alice", firstCaller)
	rows, err := db.Query("SELECT message_id, character_id, image_id, rule_id FROM ai_response_facts WHERE viewer_id='viewer' ORDER BY message_id")
	require.NoError(t, err)
	var got [][4]string
	for rows.Next() {
		var v [4]string
		require.NoError(t, rows.Scan(&v[0], &v[1], &v[2], &v[3]))
		got = append(got, v)
	}
	require.NoError(t, rows.Err())
	require.NoError(t, rows.Close())
	require.Equal(t, [][4]string{{"a", "fahad", "bill", ""}, {"b", "rom", "watch", "selected"}, {"c", "rom", "watch", "legacy"}, {"gone", "jake", "", ""}}, got)
	require.NoError(t, goose.DownTo(db, "migrations", 35))
}
