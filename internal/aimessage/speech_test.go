package aimessage

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
)

func speechFrames(n int) []byte {
	frame := make([]byte, 417)
	copy(frame, []byte{0xff, 0xfb, 0x90, 0x00})
	return bytes.Repeat(frame, n)
}

func TestSpeechTurboSingleTurn(t *testing.T) {
	for _, final := range []bool{false, true} {
		t.Run(map[bool]string{true: "final", false: "disconnect"}[final], func(t *testing.T) {
			var calls atomic.Int32
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				calls.Add(1)
				assert.Equal(t, "/v1/text-to-dialogue/stream-input", r.URL.Path)
				assert.Equal(t, "eleven_v4_turbo", r.URL.Query().Get("model_id"))
				assert.Equal(t, "sample", r.Header.Get("xi-api-key"))
				upgrader := websocket.Upgrader{}
				conn, err := upgrader.Upgrade(w, r, nil)
				if !assert.NoError(t, err) {
					return
				}
				defer func() { assert.NoError(t, conn.Close()) }()
				for _, field := range []string{"voices", "inputs", "close_socket"} {
					var msg map[string]any
					if !assert.NoError(t, conn.ReadJSON(&msg)) {
						return
					}
					assert.Contains(t, msg, field)
					assert.Len(t, msg, 1)
				}
				assert.NoError(t, conn.WriteJSON(map[string]any{"audio": speechFrames(3)}))
				if final {
					assert.NoError(t, conn.WriteJSON(map[string]any{"audio": speechFrames(2), "is_final": true}))
				}
			}))
			defer server.Close()
			c := config.Default().AIMessages
			c.TTS.BaseURL = server.URL + "/v1"
			c.TTS.Model = "eleven_v4_turbo"
			c.TTS.SpeechMode = "turbo"
			p := NewProvider()
			p.key = func(config.AIProvider, bool) string { return "sample" }
			b, err := p.Synthesize(t.Context(), c, prepared("allow"), "one")
			if final {
				require.NoError(t, err)
				require.Equal(t, speechFrames(5), b)
			} else {
				require.Error(t, err)
			}
			require.EqualValues(t, 1, calls.Load())
		})
	}
}

func TestSpeechReadersBeforeCompletion(t *testing.T) {
	s, cs, events := fixture(t)
	require.NoError(t, cs.Mutate(func(c *config.Config) error { c.AIMessages.TTS.SpeechMode = "stream"; return nil }))
	s.Sync(t.Context())
	s.Player("app", "register", "")
	s.Player("obs", "register", "")
	job, err := s.Admit(t.Context(), "twitch", "first", "viewer", "Viewer", "Hello")
	require.NoError(t, err)
	pipe, writer := io.Pipe()
	defer func() { require.NoError(t, writer.Close()) }()
	reply := completion(t, prepared("allow"))
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.Path == "/v1/text-to-dialogue/stream" {
			resp := response(nil)
			resp.Body = pipe
			return resp, nil
		}
		return response(reply), nil
	})}
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	done := make(chan struct{})
	go func() { defer close(done); s.process(ctx, job.ID) }()
	name := "ai_" + job.ID + ".mp3"
	_, err = writer.Write(speechFrames(9))
	require.NoError(t, err)
	require.Nil(t, s.StreamSpeech(name))
	_, err = writer.Write(speechFrames(1))
	require.NoError(t, err)
	require.Eventually(t, func() bool { return s.StreamSpeech(name) != nil }, time.Second, time.Millisecond)
	readers := make(chan []byte, 2)
	ready := make(chan bool, 4)
	for range 2 {
		stream := s.StreamSpeech(name)
		go func() {
			var data bytes.Buffer
			assert.NoError(t, stream(ctx, &data, func() error { ready <- true; return nil }))
			readers <- data.Bytes()
		}()
	}
	for range 2 {
		select {
		case <-ready:
		case <-ctx.Done():
			t.Fatal("no progressive audio")
		}
	}
	s.Player("app", "started", job.ID)
	_, err = writer.Write(speechFrames(20))
	require.NoError(t, err)
	require.NoError(t, writer.Close())
	<-done
	for range 2 {
		require.Equal(t, speechFrames(30), <-readers)
	}
	require.Nil(t, s.StreamSpeech(name))
	require.Equal(t, "dispatched", s.jobs[job.ID].State)
	require.Contains(t, s.jobs[job.ID].StageTimings, "first_audio")
	require.Contains(t, s.jobs[job.ID].StageTimings, "playback_start")
	require.True(t, (*events)[len(*events)-1]["streaming"].(bool))
}

func TestSpeechLimit(t *testing.T) {
	var live liveSpeech
	capped, err := live.scan(speechFrames(50), 1)
	require.NoError(t, err)
	require.True(t, capped)
	require.Equal(t, 38, live.frames)
	require.Equal(t, 38*417, live.offset)
}

func TestSpeechFlashWaitAndIsolatedTest(t *testing.T) {
	s, cs, events := fixture(t)
	require.NoError(t, cs.Mutate(func(c *config.Config) error {
		c.AIMessages.TTS.Model = "eleven_flash_v2_5"
		c.AIMessages.TTS.SpeechMode = "flash"
		c.AIMessages.TTS.WaitForComplete = true
		return nil
	}))
	s.Sync(t.Context())
	before := len(*events)
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		require.Equal(t, "/v1/text-to-speech/test_voice/stream", r.URL.Path)
		return response(speechFrames(60)), nil
	})}
	result, err := s.Test(t.Context(), "tts")
	require.NoError(t, err)
	require.Equal(t, speechFrames(60), result["audio"])
	require.Contains(t, result["metrics"], "first_audio")
	require.Len(t, *events, before)
}

func TestSpeechProgressiveDiagnostic(t *testing.T) {
	s, cs, events := fixture(t)
	require.NoError(t, cs.Mutate(func(c *config.Config) error { c.AIMessages.TTS.SpeechMode = "stream"; return nil }))
	s.Sync(t.Context())
	before := len(*events)
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		require.Equal(t, "/v1/text-to-dialogue/stream", r.URL.Path)
		return response(speechFrames(40)), nil
	})}
	var sample bytes.Buffer
	result, err := s.TestWithAudio(t.Context(), "tts", func(chunk []byte) error { _, e := sample.Write(chunk); return e })
	require.NoError(t, err)
	require.Equal(t, speechFrames(40), sample.Bytes())
	require.Equal(t, result["audio"], sample.Bytes())
	require.Len(t, *events, before)
	require.Empty(t, s.streams)
}

func TestSpeechTruncatedAfterDispatch(t *testing.T) {
	s, cs, events := fixture(t)
	require.NoError(t, cs.Mutate(func(c *config.Config) error { c.AIMessages.TTS.SpeechMode = "stream"; return nil }))
	s.Sync(t.Context())
	calls := 0
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.Path == "/v1/text-to-dialogue/stream" {
			calls++
			return response(append(speechFrames(15), 0xff)), nil
		}
		return response(completion(t, prepared("allow"))), nil
	})}
	j, err := s.Admit(t.Context(), "twitch", "truncated", "viewer", "Viewer", "Hello")
	require.NoError(t, err)
	s.process(t.Context(), j.ID)
	require.Equal(t, 1, calls)
	require.Equal(t, "failed", s.jobs[j.ID].State)
	require.Equal(t, "incomplete_response", s.jobs[j.ID].ErrorCode)
	require.Equal(t, "ai_message_cancel", (*events)[len(*events)-1]["type"])
	require.Empty(t, s.streams)
}
