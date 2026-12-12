package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/bus"
)

func TestHiddenChatOnlyAppearsInOperatorHistory(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)
	b.SetHiddenAccountLookup(func(platform, id string) bool {
		hidden, err := env.ViewerStore.ChatHidden(platform, id)
		return err != nil || hidden
	})
	get := func(path string) string {
		r := httptest.NewRecorder()
		env.Handler.ServeHTTP(r, httptest.NewRequest(http.MethodGet, path, nil))
		return r.Body.String()
	}
	update := func(body string) {
		r := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/chat-visibility/update", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		env.Handler.ServeHTTP(r, req)
		require.Equal(t, 200, r.Code)
	}
	send := func(platform, id string) {
		require.NoError(t, b.Publish(bus.ChatMessageReceived(bus.ChatMessage{Platform: platform, ID: id, UserID: "42", Username: "service", Message: "!say private"})))
	}
	update(`{"platform":"vk","user_id":"42","name":"service","hidden":true}`)
	send("vk", "hidden-vk")
	require.Eventually(t, func() bool { return strings.Contains(get("/api/messages/recent?include_hidden=1"), "hidden-vk") }, time.Second, 10*time.Millisecond)
	require.NotContains(t, get("/api/messages/recent"), "hidden-vk")
	require.NotContains(t, get("/api/viewers"), "service")
	send("youtube", "visible-youtube")
	update(`{"platform":"vk","user_id":"42","hidden":false}`)
	send("vk", "visible-vk")
	require.Eventually(t, func() bool {
		history := get("/api/messages/recent")
		return strings.Contains(history, "visible-vk") && strings.Contains(history, "visible-youtube")
	}, time.Second, 10*time.Millisecond)
	require.NotContains(t, get("/api/messages/recent"), "hidden-vk")
}
