package api

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/mechastrider/comm-relay/internal/logging"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/credentials"
)

func TestExternalHTTP(t *testing.T) {
	_, ai, cfg, _ := testAIIngest(t)
	vault, err := credentials.Headless(t.TempDir(), []string{"llm-api-key=OPENAI_API_KEY", "tts-api-key=ELEVENLABS_API_KEY"})
	require.NoError(t, err)
	cfg.Credentials = vault
	previous := slog.Default()
	session, err := logging.Setup(config.Default().Logging, cfg.Path(), false)
	require.NoError(t, err)
	t.Cleanup(func() { slog.SetDefault(previous); require.NoError(t, session.Close()) })
	readLog := func() string {
		t.Helper()
		data, err := os.ReadFile(session.FilePath())
		require.NoError(t, err)
		return string(data)
	}
	posts := 0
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
			if path == "external/address" {
				posts++
			}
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
	body := `{"request_id":"one","character_id":"mason","text":"private speech"}`
	require.Equal(t, "integration_disabled", call("external/status", "", 403)["code"])
	require.Equal(t, "integration_disabled", call("external/address", body, 403)["code"])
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
	require.Equal(t, float64(1), status["api_version"])
	checkBlock := func(reason string) {
		t.Helper()
		state := call("external/status", "", 200)
		require.Equal(t, false, state["ready"])
		require.Equal(t, reason, state["state"])
		require.Equal(t, reason, call("external/address", body, 409)["code"])
	}
	control := "ai-messages/external-control"
	require.Equal(t, "external_paused", call(control, `{"paused":true}`, 200)["state"])
	checkBlock("external_paused")
	before := readLog()
	call(control, `{"paused":true}`, 200)
	call(control, "{}", 200)
	call("external/status", "", 200)
	require.Equal(t, before, readLog())
	require.NoError(t, ai.Stop(t.Context()))
	checkBlock("external_paused")
	require.Equal(t, "paused", call(control, `{"paused":false}`, 200)["state"])
	checkBlock("paused")
	require.NoError(t, ai.Resume(t.Context()))
	require.Empty(t, ai.List(t.Context(), "", "", 10).Items)
	call("external/address", strings.Replace(body, "mason", "unverified-target", 1), 409)
	call("external/address", strings.Replace(body, "one", "bad input", 1), 400)
	lib := ai.SceneLibrary()
	lib.Episodes = []config.Episode{{ID: "episode", Title: "Test", Scenes: []config.Scene{{ID: "tape", Title: "Tape", Cast: map[string]string{"mason": ""}, ScriptOnly: []string{"mason"}}}}}
	lib.Episodes[0].Scenes = append(lib.Episodes[0].Scenes, config.Scene{ID: "live", Title: "Live", Cast: map[string]string{"mason": "secret"}, Cues: []config.Cue{
		{ID: "hold", Kind: "wait"}, {ID: "delay", Kind: "pause", Millis: 60000},
	}})
	lib.Episodes[0].Scenes = append(lib.Episodes[0].Scenes, config.Scene{ID: "auto", Title: "Auto", Cast: map[string]string{"mason": ""}, Cues: []config.Cue{{ID: "short", Kind: "pause", Millis: 10}}})
	require.NoError(t, ai.SaveScenes(lib))
	require.NoError(t, ai.ControlScene(t.Context(), "open", "tape", 0))
	recorded := call("external/characters", "", 200)
	require.Empty(t, recorded["characters"])
	require.NotEqual(t, cast["revision"], recorded["revision"])
	require.Equal(t, "character_unavailable", call("external/address", body, 409)["code"])
	require.NoError(t, ai.ControlScene(t.Context(), "close", "", ai.SceneStatus().Revision))
	require.Equal(t, cast, call("external/characters", "", 200))
	require.NoError(t, ai.ControlScene(t.Context(), "play", "auto", ai.SceneStatus().Revision))
	require.Eventually(t, func() bool { return ai.SceneStatus().Phase == "discussion" }, 3*time.Second, 10*time.Millisecond)
	require.Contains(t, readLog(), "Scene advanced")
	require.NoError(t, ai.ControlScene(t.Context(), "close", "", ai.SceneStatus().Revision))
	require.NoError(t, ai.ControlScene(t.Context(), "play", "live", ai.SceneStatus().Revision))
	busy := call("external/status", "", 200)
	require.Equal(t, false, busy["ready"])
	require.Equal(t, "scene_busy", busy["state"])
	require.Equal(t, map[string]any{"phase": "waiting", "title": "Test / Live", "step": float64(1), "count": float64(2)}, busy["scene"])
	require.Equal(t, "scene_busy", call("external/address", body, 409)["code"])
	call(control, `{"paused":true}`, 200)
	checkBlock("external_paused")
	require.Equal(t, "scene_busy", call(control, `{"paused":false}`, 200)["state"])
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
	require.NoError(t, ai.ControlScene(t.Context(), "resume", "", ai.SceneStatus().Revision))
	require.Equal(t, "scene_busy", call("external/address", strings.Replace(body, "one", "attempt", 1), 409)["code"])
	require.NoError(t, ai.ControlScene(t.Context(), "discuss", "", ai.SceneStatus().Revision))
	require.Equal(t, true, call("external/status", "", 200)["ready"])
	call("external/address", body+"{}", 400)
	body = strings.Replace(body, "one", "retry", 1)
	job := call("external/address", body, 202)
	require.Equal(t, "accepted", job["status"])
	id := job["job_id"].(string)
	require.NotEmpty(t, id)
	require.Equal(t, job, call("external/address", body, 202))
	limited := call("external/address", strings.Replace(body, "retry", "limited", 1), 429)
	require.Equal(t, "cooldown", limited["code"])
	require.Contains(t, limited, "retry_after_ms")
	require.Contains(t, readLog(), "retry_after_ms=")
	call("ai-messages/external-control", `{"rotate":true}`, 200)
	call("external/status", "", 401)
	call("external/address", strings.Replace(body, "retry", "unauthorized", 1), 401)
	require.Len(t, ai.List(t.Context(), "", "", 10).Items, 1)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error { c.AIMessages.External.Enabled = false; return nil }))
	ai.Sync(t.Context())
	log := readLog()
	require.Equal(t, posts, strings.Count(log, `msg="External address"`))
	require.Equal(t, 4, strings.Count(log, "External voice pause changed"))
	for _, part := range []string{
		"source=external-control previous_paused=false paused=true state=external_paused phase=waiting",
		"previous_paused=true paused=false state=paused",
		"previous_paused=true paused=false state=scene_busy phase=waiting",
		"enabled=false ai_paused=false", "enabled=true ai_paused=true",
		"request_id=attempt character_id=mason phase=playing result=rejected http_status=409 code=scene_busy",
		"request_id=retry character_id=mason phase=discussion result=accepted http_status=202 job_id=" + id,
		"request_id=retry character_id=mason phase=discussion result=duplicate http_status=202 job_id=" + id,
		"result=rejected http_status=401 code=invalid_token",
	} {
		require.Contains(t, log, part)
	}
	for _, secret := range []string{token, "Bearer", "private speech", "unverified-target", "bad input", "unauthorized"} {
		require.NotContains(t, log, secret)
	}
}
