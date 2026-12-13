package store

import (
	"database/sql"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"github.com/stretchr/testify/require"
)

func TestStreamTimerUpgrade(t *testing.T) {
	path := filepath.Join(t.TempDir(), "old.db")
	db, err := sql.Open("sqlite", path)
	require.NoError(t, err)
	goose.SetBaseFS(embedMigrations)
	require.NoError(t, goose.SetDialect("sqlite3"))
	require.NoError(t, goose.UpTo(db, "migrations", 38))
	_, err = db.Exec("INSERT INTO stream_sessions(id,started_at) VALUES('old','2026-01-01T10:00:00Z')")
	require.NoError(t, err)
	require.NoError(t, db.Close())
	s, err := Open(path, OpenOptions{BackupProfile: true})
	require.NoError(t, err)
	t.Cleanup(func() { require.NoError(t, s.Close()) })
	before, err := s.StreamTimer()
	require.NoError(t, err)
	require.Equal(t, "old", before.SessionID)
	require.False(t, before.Enabled)
	require.Equal(t, 120, before.Duration)
	_, err = s.db.Exec(`CREATE TRIGGER reject_timer BEFORE INSERT ON stream_timer BEGIN SELECT RAISE(ABORT,'test'); END`)
	require.NoError(t, err)
	require.Error(t, s.StartSession(time.Now()))
	after, err := s.StreamTimer()
	require.NoError(t, err)
	require.Equal(t, before, after)
	var id string
	require.NoError(t, s.db.QueryRow("SELECT id FROM stream_sessions WHERE ended_at IS NULL").Scan(&id))
	require.Equal(t, "old", id)
	backups, err := filepath.Glob(filepath.Join(filepath.Dir(path), "comm-relay.pre-migration-*.db"))
	require.NoError(t, err)
	require.Len(t, backups, 1)
	backup, err := readOnlyDatabase(backups[0])
	require.NoError(t, err)
	t.Cleanup(func() { require.NoError(t, backup.Close()) })
	version, err := currentGooseVersion(backup)
	require.NoError(t, err)
	require.EqualValues(t, 38, version)
	require.NoError(t, backup.QueryRow("SELECT id FROM stream_sessions WHERE ended_at IS NULL").Scan(&id))
	require.Equal(t, "old", id)
}

func TestStreamTimerLifecycle(t *testing.T) {
	path := filepath.Join(t.TempDir(), "profile.db")
	s, err := Open(path, OpenOptions{})
	require.NoError(t, err)
	now := time.Now().UTC().Truncate(time.Second)
	require.NoError(t, s.StartSessionWithTimer(now, "test", &TimerSettings{Enabled: true, Duration: 90}))
	timer, err := s.StreamTimer()
	require.NoError(t, err)
	minutes := 15
	extend := TimerAction{Action: "extend", SessionID: timer.SessionID, Revision: &timer.Revision, Minutes: &minutes}
	var wg sync.WaitGroup
	var results [2]error
	for i := range results {
		wg.Go(func() { _, results[i] = s.UpdateStreamTimer(extend, now.Add(97*time.Minute)) })
	}
	wg.Wait()
	require.ElementsMatch(t, []error{nil, ErrTimerConflict}, results[:])
	require.NoError(t, s.Close())
	s, err = Open(path, OpenOptions{})
	require.NoError(t, err)
	t.Cleanup(func() { require.NoError(t, s.Close()) })
	restored, err := s.StreamTimer()
	require.NoError(t, err)
	require.True(t, restored.Deadline.Equal(now.Add(105*time.Minute)))
	next := now.Add(48 * time.Hour)
	changed, err := s.StartSessionOnNewDay(next, 0)
	require.NoError(t, err)
	require.True(t, changed)
	current, err := s.StreamTimer()
	require.NoError(t, err)
	require.True(t, current.Deadline.Equal(next.Add(90*time.Minute)))
	_, err = s.UpdateStreamTimer(extend, next)
	require.ErrorIs(t, err, ErrTimerConflict)
	require.NoError(t, s.PrepareSimulation(false))
	require.NoError(t, s.ResetSimulation(next))
	reset, err := s.StreamTimer()
	require.NoError(t, err)
	require.False(t, reset.Enabled)
	require.Equal(t, 120, reset.Duration)
}
