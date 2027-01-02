package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/store"
)

func TestCollectionViewerPrivacy(t *testing.T) {
	env := newTestEnv(t, bus.New(0))
	viewer := seedViewer(t, env, "twitch", "privacy", "Alice")
	icon := "private.svg"
	_, err := env.ViewerStore.CreateAchievement(store.CreateAchievementInput{ID: "private_id", Name: "Private title", Description: "Private clue", IconAsset: &icon, Secret: true, Enabled: true, Metric: store.ProgressionMetricMessageCount, Target: 99})
	require.NoError(t, err)
	request := func(method, path, data string, status int) string {
		t.Helper()
		rec := httptest.NewRecorder()
		env.Handler.ServeHTTP(rec, httptest.NewRequest(method, "/api/"+path, strings.NewReader(data)))
		require.Equal(t, status, rec.Code, rec.Body.String())
		return rec.Body.String()
	}
	payload := `{"id":"public_set","name":"Public","metric":"achievement_all","subject_ids":["private_id"],"enabled":true}`
	require.Contains(t, request(http.MethodPost, "progression/achievements/create", payload, 200), `"target":1`)
	require.Contains(t, request(http.MethodGet, "progression/achievements", "", 200), `"subject_ids":["private_id"]`)
	for _, path := range []string{"progression/viewer?id=", "viewers/get?id="} {
		body := request(http.MethodGet, path+viewer, "", 200)
		require.Contains(t, body, "public_set")
		for _, hidden := range []string{"private_id", "Private title", "Private clue", icon} {
			require.NotContains(t, body, hidden)
		}
	}
	require.Contains(t, request(http.MethodPost, "progression/achievements/delete", `{"id":"private_id"}`, 422), "public_set")
	require.Contains(t, request(http.MethodPost, "progression/achievements/update", `{"id":"private_id","name":"Loop","metric":"achievement_all","subject_ids":["public_set"]}`, 422), "cycle")
}

func TestCollectionCommandAlertAndCooldown(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)
	db := env.ViewerStore
	viewer := seedViewer(t, env, "twitch", "42", "Alice")
	command, err := db.CreateCommand(store.CreateCommandInput{Trigger: "scores", Action: store.CommandActionShowLeaderboard, Enabled: true, CooldownSeconds: 30})
	require.NoError(t, err)
	settings, err := db.GetProgressionAlertSettings()
	require.NoError(t, err)
	settings.AchievementEnabled = true
	_, err = db.UpdateProgressionAlertSettings(*settings, time.Now())
	require.NoError(t, err)
	for _, rule := range []store.CreateAchievementInput{
		{ID: "leaf", Name: "Leaf", Metric: store.ProgressionMetricCommandCount, SubjectID: command.ID, Target: 1, Secret: true, Repeatable: true},
		{ID: "middle", Name: "Middle", Metric: store.ProgressionMetricAchievementAll, SubjectIDs: []string{"leaf"}},
		{ID: "final", Name: "Final", Metric: store.ProgressionMetricAchievementAll, SubjectIDs: []string{"middle"}, Secret: true},
	} {
		rule.Enabled, rule.Announce = true, true
		_, err = db.CreateAchievement(rule)
		require.NoError(t, err)
	}
	server := httptest.NewServer(env.Handler)
	t.Cleanup(server.Close)
	conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http")+"/ws", nil)
	require.NoError(t, err)
	t.Cleanup(func() { _ = conn.Close() })
	require.NoError(t, conn.SetReadDeadline(time.Now().Add(5*time.Second)))
	for _, id := range []string{"first", "rejected"} {
		require.NoError(t, b.Publish(bus.ChatMessageReceived(bus.ChatMessage{ID: id, Platform: "twitch", UserID: "42", Username: "alice", Message: "!scores"})))
	}
	frames := 0
	for {
		_, data, readErr := conn.ReadMessage()
		require.NoError(t, readErr)
		var frame struct {
			Type         string                  `json:"type"`
			Status       string                  `json:"status"`
			Achievements []wireAchievementUnlock `json:"achievements"`
		}
		require.NoError(t, json.Unmarshal(data, &frame))
		if frame.Type == "viewer_progression" {
			frames++
			require.NotContains(t, string(data), "subject_ids")
			var ids []string
			for _, u := range frame.Achievements {
				ids = append(ids, u.AchievementID)
			}
			require.Equal(t, []string{"leaf", "middle", "final"}, ids)
		}
		if frame.Type == "command_outcome" && frame.Status == "cooldown" {
			break
		}
	}
	require.Equal(t, 1, frames)
	value, err := db.ProgressionMetricValue(viewer, store.ProgressionMetricCommandCount, command.ID)
	require.NoError(t, err)
	require.Equal(t, 1, value)
}
