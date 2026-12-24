package api

import (
	"testing"

	"github.com/stretchr/testify/require"
)

func TestSceneDefersAwardsWithoutBlockingChat(t *testing.T) {
	c := &wsClient{send: make(chan []byte, 10)}
	h := &Hub{clients: map[*wsClient]struct{}{c: {}}}
	for _, frame := range []string{`{"type":"scene_hold"}`, `{"type":"alert","source":"award"}`, `{"type":"screen_effect"}`, `{"type":"message"}`, `{"type":"viewer_progression"}`, `{"type":"alert","scene":true}`, `{"type":"scene_end"}`} {
		h.Broadcast([]byte(frame))
	}
	require.Len(t, c.send, 6)
	for _, want := range []string{"scene_hold", "message", "alert", "scene_end", "alert", "viewer_progression"} {
		require.Equal(t, want, wireFrameType(<-c.send))
	}
}
