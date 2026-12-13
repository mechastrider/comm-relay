package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/observability"
	"github.com/mechastrider/comm-relay/internal/store"
)

func TestStreamTimerAPI(t *testing.T) {
	env := newTestEnv(t, bus.New(0))
	call := func(method, path, body string, status int) store.StreamTimer {
		t.Helper()
		rec := httptest.NewRecorder()
		env.Handler.ServeHTTP(rec, httptest.NewRequest(method, "/api/sessions/"+path, strings.NewReader(body)))
		require.Equal(t, status, rec.Code, rec.Body.String())
		var timer store.StreamTimer
		if path == "timer" && status == 200 {
			require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &timer))
		}
		return timer
	}
	get := func() store.StreamTimer { return call(http.MethodGet, "timer", "", 200) }
	before := get()
	for _, bad := range []string{`{"timer":{"enabled":true,"duration_minutes":3}}`, `{"timer":{"duration_minutes":15}}`, `{}{}`} {
		call("POST", "start", bad, 400)
		require.Equal(t, before, get())
	}
	call("POST", "start", `{"timer":{"enabled":true,"duration_minutes":45}}`, 200)
	for _, legacy := range []string{"", `{"title":"show"}`} {
		call("POST", "start", legacy, 200)
		require.True(t, get().Enabled)
		require.Equal(t, 45, get().Duration)
	}
	initial := get()
	action := func(current store.StreamTimer, fields string, status int) store.StreamTimer {
		return call("POST", "timer", fmt.Sprintf(`{"session_id":%q,"revision":%d,%s}`, current.SessionID, current.Revision, fields), status)
	}
	action(initial, `"action":"extend","minutes":10`, 400)
	extended := action(initial, `"action":"extend","minutes":15`, 200)
	require.True(t, extended.Deadline.Equal(initial.Deadline.Add(15*time.Minute)))
	action(initial, `"action":"disable"`, 409)
	edited := action(extended, `"action":"set_duration","duration_minutes":25`, 200)
	require.True(t, edited.Deadline.Equal(initial.StartedAt.Add(25*time.Minute)))
	disabled := action(edited, `"action":"disable"`, 200)
	require.Nil(t, disabled.Deadline)
	require.Equal(t, 25, disabled.Duration)
	started := action(disabled, `"action":"start","duration_minutes":60`, 200)
	require.Equal(t, initial.SessionID, started.SessionID)
	require.True(t, started.Deadline.Equal(started.StartedAt.Add(time.Hour)))
	action(started, `"action":"disable"`, 200)
	call("POST", "start", "", 200)
	require.False(t, get().Enabled)
	require.Equal(t, 60, get().Duration)
}

func TestStreamTimerAutoStartNotification(t *testing.T) {
	hub, err := NewHub(bus.New(0), nil, nil, nil)
	require.NoError(t, err)
	client := &wsClient{hub: hub, send: make(chan []byte, 1), ctx: t.Context()}
	hub.clients[client] = struct{}{}
	v := NewViewerIngest(testViewerStore(t), testConfigStore(t), nil, nil, hub, nil, nil)
	require.NoError(t, v.startStreamOnNewDay(t.Context(), time.Now().AddDate(0, 0, 3), 0))
	require.Len(t, client.send, 1)
	before := observability.Default.Snapshot().WebSocketDrops["stream_timer_changed"]
	hub.timerChanged()
	require.Greater(t, observability.Default.Snapshot().WebSocketDrops["stream_timer_changed"], before)
	require.JSONEq(t, `{"type":"stream_timer_changed"}`, string(<-client.send))
}
