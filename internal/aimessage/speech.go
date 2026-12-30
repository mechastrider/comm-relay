package aimessage

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"sync/atomic"
	"time"

	"github.com/gorilla/websocket"
	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
)

type speechKey struct{}
type speechRun struct {
	start      time.Time
	connected  atomic.Int64
	first      time.Duration
	characters int
	buf        bytes.Buffer
	progress   func([]byte) error
}

func newSpeechRun(ctx context.Context) (context.Context, *speechRun) {
	run := &speechRun{start: time.Now()}
	return context.WithValue(ctx, speechKey{}, run), run
}
func speechFrom(ctx context.Context) *speechRun {
	run, _ := ctx.Value(speechKey{}).(*speechRun)
	return run
}
func (r *speechRun) Write(b []byte) (int, error) {
	if r.buf.Len()+len(b) > 10<<20 {
		return 0, &ProviderError{Code: "response_too_large"}
	}
	if len(b) == 0 {
		return 0, nil
	}
	if r.buf.Len() == 0 {
		r.first = time.Since(r.start)
	}
	n, err := r.buf.Write(b)
	if err == nil && r.progress != nil {
		err = r.progress(r.buf.Bytes())
	}
	return n, err
}
func (r *speechRun) metrics() map[string]int64 {
	out := map[string]int64{"characters": int64(r.characters), "connect": r.connected.Load()}
	if r.first > 0 {
		out["first_audio"] = r.first.Milliseconds()
	}
	return out
}
func speechFailure(ctx context.Context, err error) error {
	if errors.Is(ctx.Err(), context.DeadlineExceeded) {
		return &ProviderError{Code: "provider_timeout"}
	}
	if e, ok := errors.As[*ProviderError](err); ok {
		return e
	}
	return &ProviderError{Code: "read_response"}
}

// One paid turn per socket. Never retry a submission whose outcome is unknown.
func (p *Provider) turbo(parent context.Context, c config.AIProvider, voice, text string, run *speechRun) ([]byte, error) {
	if !config.ValidAIEndpoint(c.BaseURL) {
		return nil, ErrInvalid
	}
	key := p.key(c, true)
	if key == "" {
		return nil, &ProviderError{Code: "missing_key", Pause: true}
	}
	ctx, cancel := context.WithTimeout(parent, time.Duration(c.TimeoutSeconds)*time.Second)
	defer cancel()
	endpoint := "ws" + strings.TrimPrefix(strings.TrimRight(c.BaseURL, "/"), "http") + "/text-to-dialogue/stream-input?model_id=eleven_v4_turbo&output_format=" + url.QueryEscape(c.OutputFormat)
	header := http.Header{}
	header.Set("xi-api-key", key)
	conn, resp, err := websocket.DefaultDialer.DialContext(ctx, endpoint, header)
	if resp != nil {
		defer func() {
			if e := resp.Body.Close(); e != nil {
				clog.Debug(ctx, "close dialogue handshake failed")
			}
		}()
	}
	if err != nil {
		if resp != nil {
			switch resp.StatusCode {
			case 401, 403:
				return nil, &ProviderError{Code: "authentication", Pause: true}
			case 402:
				return nil, &ProviderError{Code: "quota_exhausted", Pause: true}
			case 429:
				return nil, &ProviderError{Code: "rate_limited", RetryAfter: 30 * time.Second}
			}
		}
		if ctx.Err() != nil {
			return nil, speechFailure(ctx, err)
		}
		return nil, &ProviderError{Code: "network_error"}
	}
	run.connected.Store(time.Since(run.start).Milliseconds())
	closeConn := func() {
		if e := conn.Close(); e != nil {
			clog.Debug(ctx, "close dialogue socket failed")
		}
	}
	stop := context.AfterFunc(ctx, closeConn)
	defer func() {
		if stop() {
			closeConn()
		}
	}()
	conn.SetReadLimit(15 << 20)
	line := map[string]any{"inputs": []map[string]any{{"voice_id": voice, "text": text, "new_turn": true}}}
	for _, message := range []any{map[string]any{"voices": []string{voice}}, line, map[string]bool{"close_socket": true}} {
		if err = conn.WriteJSON(message); err != nil {
			return nil, speechFailure(ctx, err)
		}
	}
	for {
		var frame struct {
			Audio []byte          `json:"audio"`
			Final bool            `json:"is_final"`
			Error json.RawMessage `json:"error"`
		}
		if err = conn.ReadJSON(&frame); err != nil {
			return nil, speechFailure(ctx, err)
		}
		if len(frame.Error) > 0 && string(frame.Error) != "null" {
			var detail struct {
				Status string `json:"status"`
			}
			if json.Unmarshal(frame.Error, &detail) == nil {
				switch detail.Status {
				case "quota_exceeded":
					return nil, &ProviderError{Code: "quota_exhausted", Pause: true}
				case "invalid_api_key", "missing_permissions":
					return nil, &ProviderError{Code: "authentication", Pause: true}
				case "too_many_concurrent_requests":
					return nil, &ProviderError{Code: "rate_limited", RetryAfter: 30 * time.Second}
				}
			}
			return nil, &ProviderError{Code: "invalid_envelope"}
		}
		if _, err = run.Write(frame.Audio); err != nil {
			return nil, err
		}
		if frame.Final {
			if run.buf.Len() == 0 {
				return nil, &ProviderError{Code: "incomplete_response"}
			}
			return run.buf.Bytes(), nil
		}
	}
}
