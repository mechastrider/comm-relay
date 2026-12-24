package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/credentials"
)

func TestExternalHTTP(t *testing.T) {
	_, ai, cfg, _ := testAIIngest(t)
	vault, err := credentials.Headless(t.TempDir(), []string{"llm-api-key=OPENAI_API_KEY", "tts-api-key=ELEVENLABS_API_KEY"})
	require.NoError(t, err)
	cfg.Credentials = vault
	mux := http.NewServeMux()
	registerExternalRoutes(mux, Options{Store: cfg, AIMessages: ai})
	for _, item := range []struct{ addr, origin, auth string }{
		{"127.0.0.1:1234", "", ""},
		{"127.0.0.1:1234", "http://example.org", ""},
		{"192.0.2.1:1234", "http://127.0.0.1", ""},
		{"127.0.0.1:1234", "http://127.0.0.1", "Bearer external"},
	} {
		r := httptest.NewRequest("POST", "http://127.0.0.1/api/ai-messages/external-control", strings.NewReader(`{"rotate":true}`))
		r.RemoteAddr = item.addr
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Origin", item.origin)
		r.Header.Set("Authorization", item.auth)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		require.Equal(t, 403, w.Code)
	}
	token := ""
	call := func(path, body string, status int) map[string]any {
		t.Helper()
		method := "GET"
		if body != "" {
			method = "POST"
		}
		r := httptest.NewRequest(method, "http://127.0.0.1/api/"+path, strings.NewReader(body))
		r.RemoteAddr = "127.0.0.1:1234"
		r.Header.Set("Content-Type", "application/json")
		if strings.HasPrefix(path, "ai-messages/") {
			r.Header.Set("Origin", "http://127.0.0.1")
		} else {
			r.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		require.Equal(t, status, w.Code, w.Body.String())
		var data map[string]any
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &data))
		return data
	}
	call("external/status", "", 403)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.External.Enabled = true
		c.AIMessages.Characters[0].External = &config.ExternalCharacter{Enabled: true, VoiceNames: "Mason, Doc", Relationship: "private"}
		return nil
	}))
	call("external/status", "", 401)
	token = call("ai-messages/external-control", `{"rotate":true}`, 200)["token"].(string)
	summary := call("ai-messages/external-control", `{"inspect":true}`, 200)
	require.Equal(t, true, summary["key_saved"])
	require.NotContains(t, summary, "token")
	status := call("external/status", "", 200)
	cast := call("external/characters", "", 200)
	require.Equal(t, status["characters_revision"], cast["revision"])
	require.Equal(t, true, status["ready"])
	body := `{"request_id":"one","character_id":"mason","text":"Hello"}`
	lib := ai.SceneLibrary()
	lib.Episodes = []config.Episode{{ID: "episode", Title: "Test", Scenes: []config.Scene{{ID: "tape", Title: "Tape", Cast: map[string]string{"mason": ""}, ScriptOnly: []string{"mason"}}}}}
	lib.Episodes[0].Scenes = append(lib.Episodes[0].Scenes, config.Scene{ID: "live", Title: "Live", Cast: map[string]string{"mason": "secret"}, Cues: []config.Cue{
		{ID: "hold", Kind: "wait"}, {ID: "delay", Kind: "pause", Millis: 60000},
	}})
	require.NoError(t, ai.SaveScenes(lib))
	require.NoError(t, ai.ControlScene(t.Context(), "open", "tape", 0))
	recorded := call("external/characters", "", 200)
	require.Empty(t, recorded["characters"])
	require.NotEqual(t, cast["revision"], recorded["revision"])
	require.Equal(t, "character_unavailable", call("external/address", body, 409)["code"])
	require.NoError(t, ai.ControlScene(t.Context(), "close", "", ai.SceneStatus().Revision))
	require.Equal(t, cast, call("external/characters", "", 200))
	require.NoError(t, ai.ControlScene(t.Context(), "play", "live", ai.SceneStatus().Revision))
	busy := call("external/status", "", 200)
	require.Equal(t, false, busy["ready"])
	require.Equal(t, "scene_busy", busy["state"])
	require.Equal(t, map[string]any{"phase": "waiting", "title": "Test / Live", "step": float64(1), "count": float64(2)}, busy["scene"])
	require.Equal(t, "scene_busy", call("external/address", body, 409)["code"])
	dock := call("ai-messages/external-control", "{}", 200)
	require.Equal(t, busy["scene"], dock["scene"])
	require.Equal(t, float64(1), dock["scene_rejections"])
	require.NoError(t, ai.ControlScene(t.Context(), "continue", "", ai.SceneStatus().Revision))
	for _, phase := range []string{"playing", "paused"} {
		if phase == "paused" {
			require.NoError(t, ai.ControlScene(t.Context(), "pause", "", ai.SceneStatus().Revision))
		}
		status = call("external/status", "", 200)
		require.Equal(t, "scene_busy", status["state"])
		require.Equal(t, false, status["ready"])
		require.Equal(t, map[string]any{"phase": phase, "title": "Test / Live", "step": float64(2), "count": float64(2)}, status["scene"])
		require.Equal(t, "scene_busy", call("external/address", body, 409)["code"])
	}
	require.Equal(t, float64(3), call("ai-messages/external-control", "{}", 200)["scene_rejections"])
	require.NoError(t, ai.ControlScene(t.Context(), "discuss", "", ai.SceneStatus().Revision))
	require.Equal(t, true, call("external/status", "", 200)["ready"])
	call("external/address", body+"{}", 400)
	job := call("external/address", body, 202)
	require.Equal(t, job, call("external/address", body, 202))
	call("ai-messages/external-control", `{"rotate":true}`, 200)
	call("external/status", "", 401)
}
