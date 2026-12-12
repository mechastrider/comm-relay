package bootstrap

import (
	"context"
	"encoding/json"
	"net/http"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/store"
)

func TestSimulatorResetScopes(t *testing.T) {
	live := Options{ConfigPath: filepath.Join(t.TempDir(), "config.json"), Addr: randomListenAddr(t)}
	post := func(route, body string) int {
		t.Helper()
		response, err := http.Post("http://"+live.Addr+"/api/simulator/"+route, "application/json", strings.NewReader(body))
		require.NoError(t, err)
		require.NoError(t, response.Body.Close())
		return response.StatusCode
	}
	const resetAll = `{"scope":"all","confirmed":true}`
	const resetAlice = `{"scope":"viewer","actor":"alice","confirmed":true}`
	normal, err := New(live)
	require.NoError(t, err)
	require.NoError(t, normal.Start(context.Background()))
	require.Equal(t, http.StatusMethodNotAllowed, post("reset", resetAll))
	require.Error(t, normal.viewerStore.ResetSimulation(time.Now()))
	require.NoError(t, normal.Stop(context.Background()))

	opts := live.WithChatSimulator()
	opts.Addr = live.Addr
	app, err := New(opts)
	require.NoError(t, err)
	defer func() { require.NoError(t, app.Stop(context.Background())) }()
	require.NoError(t, app.Start(context.Background()))
	db := app.viewerStore
	session, err := db.CurrentSessionID()
	require.NoError(t, err)
	for _, actor := range []string{"alice", "boris"} {
		require.Equal(t, http.StatusAccepted, post("send", `{"actor":"`+actor+`","message":"hello"}`))
		require.Equal(t, http.StatusOK, post("unlock", `{"actor":"`+actor+`","achievement_id":"achievement_contractor"}`))
		_, grantErr := db.ApplyAward(store.ChatIdentity{Platform: "simulator", UserID: actor, Username: actor}, 17, 0, time.Now())
		require.NoError(t, grantErr)
	}
	recentCount := func() int {
		response, getErr := http.Get(app.AdminURL() + "api/messages/recent")
		require.NoError(t, getErr)
		defer func() { _ = response.Body.Close() }()
		var recent struct {
			Messages []json.RawMessage `json:"messages"`
		}
		require.NoError(t, json.NewDecoder(response.Body).Decode(&recent))
		return len(recent.Messages)
	}
	require.Eventually(t, func() bool { return recentCount() == 2 }, 3*time.Second, 10*time.Millisecond)
	for _, body := range []string{`{}`, `{"scope":"all"}`, `{"scope":"viewer","confirmed":true}`, `{"scope":"all","actor":"alice","confirmed":true}`, `{"scope":"viewer","actor":"unknown","confirmed":true}`} {
		require.Equal(t, http.StatusUnprocessableEntity, post("reset", body))
	}
	require.Equal(t, http.StatusOK, post("reset", resetAlice))
	require.Equal(t, 1, recentCount())
	alice, found := db.ViewerIDForIdentity("simulator", "alice")
	require.True(t, found)
	progress, err := db.GetViewerProgression(alice)
	require.NoError(t, err)
	require.Zero(t, progress.XP)
	require.Empty(t, progress.Unlocks)
	boris, found := db.ViewerIDForIdentity("simulator", "boris")
	require.True(t, found)
	progress, err = db.GetViewerProgression(boris)
	require.NoError(t, err)
	require.GreaterOrEqual(t, progress.XP, 17)
	require.NotEmpty(t, progress.Unlocks)
	current, err := db.CurrentSessionID()
	require.NoError(t, err)
	require.Equal(t, session, current)
	require.NoError(t, db.Merge(alice, boris, 0, time.Now()))
	require.Equal(t, http.StatusConflict, post("reset", resetAlice))
	require.Equal(t, http.StatusOK, post("reset", resetAll))
	require.Zero(t, recentCount())
	_, found = db.ViewerIDForIdentity("simulator", "boris")
	require.False(t, found)
	current, err = db.CurrentSessionID()
	require.NoError(t, err)
	require.NotEqual(t, session, current)
	require.Equal(t, http.StatusOK, post("unlock", `{"actor":"alice","achievement_id":"achievement_contractor"}`))
}
