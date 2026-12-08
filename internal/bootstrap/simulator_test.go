package bootstrap

import (
	"context"
	"encoding/json"
	"net/http"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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
	defer func() { require.NoError(t, normal.Stop(context.Background())) }()
	sim := live.WithChatSimulator()
	require.Equal(t, "127.0.0.1:17879", sim.Addr)
	sim.Addr = randomListenAddr(t)
	app := start(sim)
	defer func() { require.NoError(t, app.Stop(context.Background())) }()

	post := func(app *App, body string) int {
		r, err := http.Post(app.AdminURL()+"api/simulator/send", "application/json", strings.NewReader(body))
		require.NoError(t, err)
		require.NoError(t, r.Body.Close())
		return r.StatusCode
	}
	const nickname = "Кот 👩🏽‍🚀 <夜> e\u0301"
	const line = `{"actor":"alice","message":"!hello","nickname":"` + nickname + `"}`
	require.Equal(t, http.StatusMethodNotAllowed, post(normal, line))
	require.Equal(t, http.StatusUnprocessableEntity, post(app, `{"actor":"twitch","message":"spoof"}`))
	require.Equal(t, http.StatusUnprocessableEntity, post(app, `{"actor":"alice","message":"test","nickname":"`+strings.Repeat("🐱", 65)+`"}`))
	require.Equal(t, http.StatusAccepted, post(app, line))
	require.Eventually(t, func() bool {
		_, found := app.viewerStore.ViewerIDForIdentity("simulator", "alice")
		return found
	}, 5*time.Second, 10*time.Millisecond)
	id, _ := app.viewerStore.ViewerIDForIdentity("simulator", "alice")
	_, found := normal.viewerStore.ViewerIDForIdentity("simulator", "alice")
	require.False(t, found)
	var recent struct {
		Messages []struct {
			Platform, Message, ID, Username string
			DisplayName                     string `json:"display_name"`
		}
	}
	require.EventuallyWithT(t, func(check *assert.CollectT) {
		r, err := http.Get(app.AdminURL() + "api/messages/recent")
		require.NoError(check, err)
		defer func() { require.NoError(check, r.Body.Close()) }()
		require.NoError(check, json.NewDecoder(r.Body).Decode(&recent))
		require.Len(check, recent.Messages, 1)
	}, 5*time.Second, 10*time.Millisecond)
	require.Equal(t, "simulator", recent.Messages[0].Platform)
	require.Equal(t, "!hello", recent.Messages[0].Message)
	require.Equal(t, nickname, recent.Messages[0].DisplayName)
	require.Equal(t, nickname, recent.Messages[0].Username)
	require.NotEmpty(t, recent.Messages[0].ID)
	require.NoError(t, app.Stop(context.Background()))
	app = start(sim)
	restored, found := app.viewerStore.ViewerIDForIdentity("simulator", "alice")
	require.True(t, found)
	require.Equal(t, id, restored)
}
