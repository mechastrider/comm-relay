package api

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/config"
)

// Serializes config enable and command-name changes so m cannot be reserved concurrently.
var aiConfigurationMu sync.Mutex

type aiMessagesHandler struct{ service *aimessage.Service }

func (h aiMessagesHandler) available(w http.ResponseWriter) bool {
	if h.service == nil {
		writeError(w, 503, "AI messages unavailable")
		return false
	}
	return true
}
func aiError(w http.ResponseWriter, r *http.Request, err error) {
	if fields := config.ValidationFields(err); len(fields) > 0 {
		writeFieldErrors(w, http.StatusBadRequest, "Check the highlighted fields.", fields)
		return
	}
	switch {
	case errors.Is(err, config.ErrInvalidConfig):
		writeError(w, 400, err.Error())
	case errors.Is(err, aimessage.ErrInvalid):
		writeError(w, 400, err.Error())
	case errors.Is(err, aimessage.ErrConflict):
		writeError(w, 409, "AI message changed, expired, or queue is full")
	case errors.Is(err, aimessage.ErrNotFound):
		writeError(w, 404, "AI message not found")
	case errors.Is(err, aimessage.ErrProviderPaused):
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "Provider failure paused admission", "code": "provider_paused"})
	case errors.Is(err, aimessage.ErrUnavailable):
		writeError(w, 503, "AI messages disabled or paused")
	default:
		if _, ok := errors.As[*aimessage.ProviderError](err); ok {
			writeError(w, 502, err.Error())
			return
		}
		clog.Errorf(r.Context(), "AI message request: %w", err)
		writeError(w, 500, "AI message operation failed")
	}
}
func (h aiMessagesHandler) list(w http.ResponseWriter, r *http.Request) {
	if !h.available(w) {
		return
	}
	limit := 50
	if raw := r.URL.Query().Get("limit"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 || n > 100 {
			writeError(w, 400, "invalid limit")
			return
		}
		limit = n
	}
	writeJSON(w, 200, h.service.List(r.Context(), r.URL.Query().Get("state"), r.URL.Query().Get("before_id"), limit))
}
func (h aiMessagesHandler) action(action string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		var body struct {
			JobID            string `json:"job_id"`
			ExpectedRevision int    `json:"expected_revision"`
			Profile          string `json:"profile"`
		}
		d := json.NewDecoder(io.LimitReader(r.Body, 4097))
		d.DisallowUnknownFields()
		if d.Decode(&body) != nil {
			writeError(w, 400, "invalid request")
			return
		}
		var extra any
		if d.Decode(&extra) != io.EOF {
			writeError(w, 400, "invalid request")
			return
		}
		switch action {
		case "stop", "resume":
			aiConfigurationMu.Lock()
			var err error
			if action == "stop" {
				err = h.service.Stop(r.Context())
			} else {
				err = h.service.Resume(r.Context())
			}
			aiConfigurationMu.Unlock()
			if err != nil {
				aiError(w, r, err)
				return
			}
			writeJSON(w, 200, h.service.List(r.Context(), "", "", 1))
		case "clear-history":
			writeJSON(w, 200, map[string]int{"deleted": h.service.ClearHistory(r.Context())})
		case "test":
			var output func([]byte) error
			streaming := false
			encoder := json.NewEncoder(w)
			if body.Profile == "tts" && r.Header.Get("Accept") == "application/x-ndjson" {
				w.Header().Set("Cache-Control", "no-store")
				output = func(chunk []byte) error {
					if !streaming {
						w.Header().Set("Content-Type", "application/x-ndjson")
						streaming = true
					}
					if err := encoder.Encode(map[string]any{"chunk": chunk}); err != nil {
						return err
					}
					return http.NewResponseController(w).Flush()
				}
			}
			result, err := h.service.TestWithAudio(r.Context(), body.Profile, output)
			if streaming {
				if err != nil {
					code := "read_response"
					if provider, ok := errors.As[*aimessage.ProviderError](err); ok {
						code = provider.Code
					}
					result = map[string]any{"error": code}
				}
				if e := encoder.Encode(result); e != nil {
					clog.Debug(r.Context(), "AI test player disconnected")
				}
				return
			}
			if err != nil {
				if provider, ok := errors.As[*aimessage.ProviderError](err); ok {
					clog.Warn(r.Context(), "AI provider connection test failed", "profile", body.Profile,
						"cause", provider.Code, "http_status", provider.Status,
						"request_id", provider.RequestID, "field", provider.Field, "rule", provider.Rule)
					if provider.Rule != "" {
						field := provider.Field
						if field == "" {
							field = "response"
						}
						writeFieldErrors(w, http.StatusBadGateway, err.Error(), map[string]string{field: provider.Rule})
						return
					}
				}
				aiError(w, r, err)
				return
			}
			writeJSON(w, 200, result)
		default:
			job, err := h.service.Action(r.Context(), body.JobID, body.ExpectedRevision, action)
			if err != nil {
				aiError(w, r, err)
				return
			}
			writeJSON(w, 200, job)
		}
	}
}
func registerAIRoutes(mux *http.ServeMux, service *aimessage.Service) {
	h := aiMessagesHandler{service: service}
	h.registerScenes(mux)
	mux.HandleFunc("GET /api/ai-messages", h.list)
	mux.HandleFunc("GET /api/ai-messages/detail", func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		detail, err := service.Detail(r.Context(), r.URL.Query().Get("id"), r.URL.Query().Get("traces") == "true")
		if err != nil {
			aiError(w, r, err)
			return
		}
		writeJSON(w, 200, detail)
	})
	mux.HandleFunc("POST /api/ai-messages/capture", func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			writeError(w, http.StatusUnsupportedMediaType, "expected JSON")
			return
		}
		var body struct {
			Enabled *bool `json:"enabled"`
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&body) != nil || body.Enabled == nil {
			writeError(w, 400, "expected enabled")
			return
		}
		service.SetCapture(*body.Enabled)
		writeJSON(w, 200, body)
	})
	mux.HandleFunc("POST /api/ai-messages/pronunciation-preview", func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		var input struct {
			Text string `json:"text"`
		}
		if r.Header.Get("Content-Type") != "application/json" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048)).Decode(&input) != nil {
			writeError(w, 400, "expected JSON")
			return
		}
		result, err := service.PreviewName(r.Context(), input.Text)
		if err != nil {
			aiError(w, r, err)
			return
		}
		writeJSON(w, 200, result)
	})
	mux.HandleFunc("POST /api/ai-messages/check-keywords", h.checkKeywords)
	mux.HandleFunc("POST /api/ai-messages/preview", h.preview)
	for _, action := range []string{"approve", "retry", "reject", "cancel", "stop", "resume", "clear-history", "test"} {
		mux.HandleFunc("POST /api/ai-messages/"+action, h.action(action))
	}
}

func (h aiMessagesHandler) preview(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if !h.available(w) {
		return
	}
	var body struct {
		Kind        string                     `json:"kind"`
		Rules       []config.KeywordRule       `json:"rules"`
		Keyword     *config.KeywordRule        `json:"keyword"`
		Greeting    *aimessage.GreetingPreview `json:"greeting"`
		ImageID     string                     `json:"image_id"`
		CharacterID string                     `json:"character_id"`
		Text        string                     `json:"text"`
	}
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<20))
	d.DisallowUnknownFields()
	if d.Decode(&body) != nil {
		writeError(w, 400, "invalid request")
		return
	}
	var extra any
	if d.Decode(&extra) != io.EOF {
		writeError(w, 400, "invalid request")
		return
	}
	var result aimessage.PreviewResult
	var err error
	if body.Keyword != nil || body.Rules != nil {
		if body.Keyword != nil {
			body.Keyword.Enabled = true
			body.Rules = []config.KeywordRule{*body.Keyword}
		}
		result, err = h.service.PreviewKeywords(r.Context(), body.Text, body.Rules)
	} else if body.Greeting != nil {
		result, err = h.service.PreviewGreeting(r.Context(), *body.Greeting)
	} else {
		result, err = h.service.PreviewMode(r.Context(), body.CharacterID, body.Text, body.Kind, body.ImageID)
	}
	if err != nil {
		aiError(w, r, err)
		return
	}
	writeJSON(w, 200, result)
}
func (h aiMessagesHandler) checkKeywords(w http.ResponseWriter, r *http.Request) {
	if !h.available(w) {
		return
	}
	var body struct {
		Text  string               `json:"text"`
		Rules []config.KeywordRule `json:"rules"`
	}
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<20))
	d.DisallowUnknownFields()
	if d.Decode(&body) != nil || d.Decode(new(any)) != io.EOF {
		writeError(w, 400, "invalid request")
		return
	}
	match, err := h.service.CheckKeywords(body.Text, body.Rules)
	if err != nil {
		aiError(w, r, err)
		return
	}
	writeJSON(w, 200, map[string]any{"candidates": match, "shadowed_by_name": len(match) > 0 && h.service.KeywordShadowed(body.Text, body.Rules)})
}
func aiTriggerConflict(cfg *config.Store, trigger string, aliases []string) bool {
	if cfg == nil {
		return false
	}
	snapshot := cfg.Snapshot()
	for _, name := range append([]string{trigger}, aliases...) {
		name = strings.TrimPrefix(strings.TrimSpace(name), "!")
		for _, binding := range snapshot.AIMessages.Commands {
			if strings.EqualFold(name, binding.Trigger) {
				return true
			}
		}
		if snapshot.AIMessages.Reactions[strings.ToLower(name)].Enabled || aimessage.IsSpeechTrigger(name) {
			return true
		}
	}
	return false
}
