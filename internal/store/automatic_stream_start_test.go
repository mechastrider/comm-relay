package store_test

import (
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/store"
)

func TestStartSessionOnNewDay_ReopenedProfileAndConcurrentActivity(t *testing.T) {
	path := filepath.Join(t.TempDir(), "profile.db")
	db, err := store.Open(path, store.OpenOptions{})
	require.NoError(t, err)
	start := time.Date(2026, 12, 1, 21, 0, 0, 0, time.Local)
	require.NoError(t, db.StartNamedSession(start, "Evening"))
	require.NoError(t, db.Close())
	db, err = store.Open(path, store.OpenOptions{})
	require.NoError(t, err)
	t.Cleanup(func() { require.NoError(t, db.Close()) })
	now := start.AddDate(0, 0, 4)
	var wg sync.WaitGroup
	var started [4]bool
	var errs [4]error
	for i := range started {
		wg.Go(func() { started[i], errs[i] = db.StartSessionOnNewDay(now, 9) })
	}
	wg.Wait()
	count := 0
	for i, changed := range started {
		require.NoError(t, errs[i])
		if changed {
			count++
		}
	}
	require.Equal(t, 1, count)
	changed, err := db.StartSessionOnNewDay(start, 9)
	require.NoError(t, err)
	require.False(t, changed)
}
