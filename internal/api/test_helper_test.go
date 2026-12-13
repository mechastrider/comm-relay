package api

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/command"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/leaderboard"
	"github.com/mechastrider/comm-relay/internal/recap"
	"github.com/mechastrider/comm-relay/internal/store"
)

type testEnv struct {
	Handler     http.Handler
	Bus         *bus.Bus
	ViewerStore *store.Store
	ConfigStore *config.Store
	Matcher     *command.Matcher
	Visibility  *leaderboard.Controller
	Recap       *recap.Controller
	Hub         *Hub
}

func testViewerStore(t *testing.T) *store.Store {
	t.Helper()

	dir := t.TempDir()
	path := filepath.Join(dir, "comm-relay.db")
	s, err := store.Open(path, store.OpenOptions{TimeLocale: "en-GB"})
	require.NoError(t, err)
	t.Cleanup(func() {
		require.NoError(t, s.Close())
		// On Windows a SQLite file can still be pending deletion when
		// testing removes the directory. Retry only this test's DB directory.
		if runtime.GOOS == "windows" {
			deadline := time.Now().Add(time.Second)
			for {
				err := os.RemoveAll(dir)
				if err == nil || time.Now().After(deadline) {
					require.NoError(t, err)
					break
				}
				time.Sleep(10 * time.Millisecond)
			}
		}
	})

	return s
}

func testHandler(t *testing.T) http.Handler {
	t.Helper()
	return newTestEnv(t, bus.New(0)).Handler
}

func newTestEnv(t *testing.T, b *bus.Bus) testEnv {
	t.Helper()

	ctx, cancel := context.WithCancel(context.Background())

	cfgStore := testConfigStore(t)
	viewerStore := testViewerStore(t)
	matcher := command.NewMatcher(viewerStore)

	hub, err := NewHub(b, matcher, cfgStore, viewerStore)
	require.NoError(t, err)

	history := NewMessageHistory(0)
	history.SetViewerStore(viewerStore)
	history.SetConfigStore(cfgStore)
	publisher := NewLeaderboardPublisher(hub, viewerStore, cfgStore)
	recapController := recap.NewController(func(state recap.State) {
		hub.BroadcastStreamRecapState(state)
	})
	visibility, err := leaderboard.NewController(cfgStore, func(snapshot leaderboard.Snapshot) {
		_ = b.Publish(bus.LeaderboardVisibilityChanged(snapshot))
	})
	require.NoError(t, err)
	ingest := NewViewerIngest(viewerStore, cfgStore, publisher, matcher, hub, nil, visibility)
	ingest.SetRecapController(recapController)
	ingest.SetMessageHistory(history)

	var wg sync.WaitGroup
	wg.Add(3)
	go func() {
		defer wg.Done()
		if runErr := visibility.Run(ctx); runErr != nil {
			t.Errorf("run leaderboard visibility controller: %v", runErr)
		}
	}()
	go func() {
		defer wg.Done()
		hub.Run(ctx)
	}()
	go func() {
		defer wg.Done()
		ingest.Run(ctx, b)
	}()

	require.Eventually(t, func() bool {
		return b.SubscriberCount() >= 2
	}, time.Second, 5*time.Millisecond)
	require.Eventually(t, func() bool {
		_, snapshotErr := visibility.Snapshot(context.Background())
		return snapshotErr == nil
	}, time.Second, time.Millisecond)

	t.Cleanup(func() {
		cancel()
		publisher.Stop()
		done := make(chan struct{})
		go func() {
			wg.Wait()
			close(done)
		}()
		select {
		case <-done:
		case <-time.After(2 * time.Second):
			t.Fatal("timed out waiting for api test runnables to stop")
		}
		require.NoError(t, viewerStore.Close())
	})

	handler, err := NewHandler(Options{
		Hub:                   hub,
		Store:                 cfgStore,
		ViewerStore:           viewerStore,
		LeaderboardPublisher:  publisher,
		LeaderboardVisibility: visibility,
		StreamRecap:           recapController,
		History:               history,
	})
	require.NoError(t, err)

	return testEnv{
		Handler:     handler,
		Bus:         b,
		ViewerStore: viewerStore,
		ConfigStore: cfgStore,
		Matcher:     matcher,
		Visibility:  visibility,
		Recap:       recapController,
		Hub:         hub,
	}
}

func testHandlerWithBus(t *testing.T, b *bus.Bus) http.Handler {
	t.Helper()
	return newTestEnv(t, b).Handler
}

func testConfigStore(t *testing.T) *config.Store {
	t.Helper()

	path := filepath.Join(t.TempDir(), "config.json")
	cfg, err := config.Load(path)
	require.NoError(t, err)

	store, err := config.NewStore(path, cfg)
	require.NoError(t, err)

	return store
}

func seedViewer(t *testing.T, env testEnv, platform, userID, displayName string) string {
	t.Helper()

	cfg := env.ConfigStore.Snapshot()
	require.NoError(t, env.ViewerStore.ApplyChat(store.ChatIdentity{
		Platform:    platform,
		UserID:      userID,
		DisplayName: displayName,
	}, store.ActivitySettings{
		IntervalSeconds: cfg.ActivityIntervalSeconds,
		SessionLimit:    cfg.ActivitySessionLimit,
		XP:              cfg.ActivityXP,
	}, cfg.DayResetHour, time.Now()))

	rec := httptest.NewRecorder()
	env.Handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/viewers", nil))
	require.Equal(t, http.StatusOK, rec.Code)

	var payload struct {
		Viewers []struct {
			ID       string `json:"id"`
			LastSeen struct {
				Platform string `json:"platform"`
				UserID   string `json:"user_id"`
			} `json:"last_seen"`
		} `json:"viewers"`
	}
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &payload))

	for _, viewer := range payload.Viewers {
		if viewer.LastSeen.Platform == platform && viewer.LastSeen.UserID == userID {
			return viewer.ID
		}
	}

	require.Fail(t, "viewer identity not found", platform, userID)
	return ""
}
