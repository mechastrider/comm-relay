package bootstrap

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
	"github.com/mechastrider/comm-relay/internal/store"
)

func TestSimulatorIsolatesIngestAndPreservesViewer(t *testing.T) {
	live := Options{ConfigPath: filepath.Join(t.TempDir(), "config.json"), Addr: randomListenAddr(t)}
	start := func(opts Options) *App {
		app, err := New(opts)
		require.NoError(t, err)
		require.NoError(t, app.Start(context.Background()))
		return app
	}
	normal := start(live)
	sim := live.WithChatSimulator()
	_, err := New(sim)
	require.ErrorContains(t, err, "close the live instance")
	port, err := strconv.Atoi(strings.TrimPrefix(live.Addr, "127.0.0.1:"))
	require.NoError(t, err)
	require.NoError(t, normal.Config.Mutate(func(cfg *config.Config) error {
		cfg.ServerPort = port
		return nil
	}))

	post := func(app *App, body string) int {
		r, postErr := http.Post(app.AdminURL()+"api/simulator/send", "application/json", strings.NewReader(body))
		require.NoError(t, postErr)
		require.NoError(t, r.Body.Close())
		return r.StatusCode
	}
	const nickname = "Кот 👩🏽‍🚀 <夜> e\u0301"
	const line = `{"actor":"alice","message":"!hello","nickname":"` + nickname + `"}`
	require.Equal(t, http.StatusMethodNotAllowed, post(normal, line))
	require.NoError(t, normal.Stop(context.Background()))
	app := start(sim)
	defer func() { require.NoError(t, app.Stop(context.Background())) }()
	require.Equal(t, normal.AdminURL(), app.AdminURL())
	require.Equal(t, http.StatusUnprocessableEntity, post(app, `{"actor":"twitch","message":"spoof"}`))
	require.Equal(t, http.StatusUnprocessableEntity, post(app, `{"actor":"alice","message":"test","nickname":"`+strings.Repeat("🐱", 65)+`"}`))
	require.Equal(t, http.StatusAccepted, post(app, line))
	require.Eventually(t, func() bool {
		_, found := app.viewerStore.ViewerIDForIdentity("simulator", "alice")
		return found
	}, 5*time.Second, 10*time.Millisecond)
	id, _ := app.viewerStore.ViewerIDForIdentity("simulator", "alice")

	var recent struct {
		Messages []struct {
			Platform, Message, ID, Username string
			DisplayName                     string `json:"display_name"`
		}
	}
	require.EventuallyWithT(t, func(check *assert.CollectT) {
		r, getErr := http.Get(app.AdminURL() + "api/messages/recent")
		require.NoError(check, getErr)
		defer func() { require.NoError(check, r.Body.Close()) }()
		require.NoError(check, json.NewDecoder(r.Body).Decode(&recent))
		require.Len(check, recent.Messages, 1)
	}, 5*time.Second, 10*time.Millisecond)
	require.Equal(t, "simulator", recent.Messages[0].Platform)
	require.Equal(t, "!hello", recent.Messages[0].Message)
	require.Equal(t, nickname, recent.Messages[0].DisplayName)
	require.Equal(t, nickname, recent.Messages[0].Username)
	require.NotEmpty(t, recent.Messages[0].ID)
	achievements, err := app.viewerStore.ListAchievements()
	require.NoError(t, err)
	require.NotEmpty(t, achievements)
	unlock, err := app.viewerStore.SimulateAchievement("alice", nickname, achievements[0].ID, time.Now().UTC())
	require.NoError(t, err)
	require.NoError(t, app.Stop(context.Background()))
	app = start(sim)
	restored, found := app.viewerStore.ViewerIDForIdentity("simulator", "alice")
	require.True(t, found)
	require.Equal(t, id, restored)
	history, err := app.viewerStore.ListAchievementUnlocks(id)
	require.NoError(t, err)
	require.Contains(t, history, *unlock)
	require.NoError(t, app.Stop(context.Background()))
	normal = start(live)
	defer func() { require.NoError(t, normal.Stop(context.Background())) }()
	_, found = normal.viewerStore.ViewerIDForIdentity("simulator", "alice")
	require.False(t, found)
}

func TestSimulationRefreshesCatalogAndMediaWithoutWritingBack(t *testing.T) {
	live := Options{ConfigPath: filepath.Join(t.TempDir(), "config.json")}
	sim := live.WithChatSimulator()
	normal, err := New(live)
	require.NoError(t, err)
	const image = "asset_0011223344556677.png"
	dir := overlayassets.DirForConfig(live.ConfigPath)
	require.NoError(t, os.MkdirAll(dir, 0700))
	require.NoError(t, os.WriteFile(filepath.Join(dir, image), []byte("live"), 0600))
	require.NoError(t, os.WriteFile(filepath.Join(dir, "avatar.png"), []byte("private"), 0600))
	award, err := normal.viewerStore.CreateAward(store.CreateAwardInput{
		Name: "Simulation fixture", Points: 17, SplashTemplate: "Bravo!", ImageAsset: image,
	})
	require.NoError(t, err)
	require.NoError(t, normal.Stop(context.Background()))

	// A pre-existing simulator may have independently edited catalogs.
	previous, err := New(Options{ConfigPath: sim.ConfigPath})
	require.NoError(t, err)
	require.NoError(t, previous.Stop(context.Background()))
	var app *App
	for range 2 {
		app, err = New(sim)
		require.NoError(t, err)
		require.Equal(t, "http://127.0.0.1:17877/", app.AdminURL())
		got, awardErr := app.viewerStore.GetAward(award.ID)
		require.NoError(t, awardErr)
		require.Equal(t, award, got)
		testDir := overlayassets.DirForConfig(sim.ConfigPath)
		data, readErr := os.ReadFile(filepath.Join(testDir, image))
		require.NoError(t, readErr)
		require.Equal(t, "live", string(data))
		require.NoFileExists(t, filepath.Join(testDir, "avatar.png"))
		require.NoError(t, app.viewerStore.DeleteAward(award.ID))
		require.NoError(t, os.WriteFile(filepath.Join(testDir, image), []byte("test"), 0600))
		require.NoError(t, app.Stop(context.Background()))
	}
	backups, err := filepath.Glob(filepath.Join(filepath.Dir(sim.ConfigPath), "before-simulation-refresh-*.db"))
	require.NoError(t, err)
	require.Len(t, backups, 1)
	ready, err := store.HasProfileSettings(backups[0])
	require.NoError(t, err)
	require.True(t, ready)
	data, err := os.ReadFile(filepath.Join(dir, image))
	require.NoError(t, err)
	require.Equal(t, "live", string(data))
}

func TestSimulationFirstLaunchUsesDefaultPort(t *testing.T) {
	live := Options{ConfigPath: filepath.Join(t.TempDir(), "config.json")}
	app, err := New(live.WithChatSimulator())
	require.NoError(t, err)
	require.Equal(t, "127.0.0.1:17877", app.listenAddr)
	require.NoError(t, app.Stop(context.Background()))
	path, err := store.DBPath(live.ConfigPath)
	require.NoError(t, err)
	require.NoFileExists(t, path)
}
