package api

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/muonsoft/clog"

	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/observability"
)

const externalSlot = "external-dialogue"

var requestID = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,128}$`)

type externalHandler struct {
	opts            Options
	mu              sync.Mutex
	last            string
	failure         string
	sceneRejections uint64
}
type externalPersona struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	Names        []string `json:"voice_names"`
	Capabilities []string `json:"capabilities"`
}

func registerExternalRoutes(mux *http.ServeMux, opts Options) {
	h := &externalHandler{opts: opts}
	mux.HandleFunc("GET /api/external/status", h.client)
	mux.HandleFunc("GET /api/external/characters", h.client)
	mux.HandleFunc("POST /api/external/address", h.client)
	mux.HandleFunc("POST /api/ai-messages/external-control", h.control)
}

func (h *externalHandler) control(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if !localJSONRequest(r) || r.Header.Get("Origin") == "" || r.Header.Get("Authorization") != "" {
		writeError(w, 403, "local only")
		return
	}
	var in struct {
		Inspect bool  `json:"inspect"`
		Rotate  bool  `json:"rotate"`
		Paused  *bool `json:"paused"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&in) != nil || decoder.Decode(new(any)) != io.EOF {
		writeError(w, 400, "invalid control")
		return
	}
	if h.opts.AIMessages == nil {
		writeError(w, 503, "unavailable")
		return
	}
	out := map[string]any{"enabled": h.opts.Store.Snapshot().AIMessages.External.Enabled}
	if in.Rotate {
		secret := make([]byte, 32)
		rand.Read(secret)
		key := base64.RawURLEncoding.EncodeToString(secret)
		creds := h.opts.Store.Credentials
		if creds == nil || creds.Set(externalSlot, key) != nil {
			writeError(w, 503, "credentials unavailable")
			return
		}
		out["token"] = key
	} else if in.Inspect {
		if vault := h.opts.Store.Credentials; vault != nil {
			key, err := vault.Get(externalSlot)
			out["key_saved"] = err == nil && key != ""
		}
	}
	out["operator"] = h.opts.AIMessages.OperatorFeedback()
	out["state"], out["scene"], _ = h.opts.AIMessages.ExternalState(in.Paused)
	h.mu.Lock()
	out["scene_rejections"] = h.sceneRejections
	out["last_request"], out["failure"] = h.last, h.failure
	h.mu.Unlock()
	writeJSON(w, 200, out)
}

func externalCatalogue(c config.AIMessages, scriptOnly []string) ([]externalPersona, string) {
	cast := []externalPersona{}
	for _, ch := range c.Characters {
		if ch.External != nil && ch.External.Enabled && !slices.Contains(scriptOnly, ch.ID) {
			cast = append(cast, externalPersona{ch.ID, ch.Label, ch.External.Names(), []string{"dialogue"}})
		}
	}
	data, _ := json.Marshal(cast)
	hash := sha256.Sum256(data)
	return cast, hex.EncodeToString(hash[:8])
}

func (h *externalHandler) client(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	reject := func(status int, code string, wait int, fields ...any) {
		h.mu.Lock()
		h.failure = code
		if code == "scene_busy" {
			h.sceneRejections++
		}
		h.mu.Unlock()
		observability.Default.RecordAIMessage("external_rejected")
		body := map[string]any{"status": "rejected", "code": code}
		if wait > 0 {
			body["retry_after_ms"] = wait
			fields = append(fields, "retry_after_ms", wait)
		}
		if r.Method == http.MethodPost {
			fields = append(fields, "result", "rejected", "http_status", status, "code", code)
			clog.Info(r.Context(), "External address", fields...)
		}
		writeJSON(w, status, body)
	}
	if !localRequest(r) || r.Method == "POST" && !localJSONRequest(r) {
		reject(403, "local_only", 0)
		return
	}
	a := h.opts.Store.Snapshot().AIMessages
	e := a.External
	if !e.Enabled {
		reject(403, "integration_disabled", 0)
		return
	}
	creds := h.opts.Store.Credentials
	if creds == nil || h.opts.AIMessages == nil {
		reject(503, "unavailable", 0)
		return
	}
	token, err := creds.Get(externalSlot)
	if err != nil || token == "" || subtle.ConstantTimeCompare([]byte("Bearer "+token), []byte(r.Header.Get("Authorization"))) != 1 {
		reject(401, "invalid_token", 0)
		return
	}
	h.mu.Lock()
	h.last = time.Now().UTC().Format(time.RFC3339)
	h.mu.Unlock()
	if r.Method == "POST" {
		h.address(w, r, reject)
		return
	}
	state, scene, recorded := h.opts.AIMessages.ExternalState(nil)
	cast, revision := externalCatalogue(a, recorded)
	if r.URL.Path == "/api/external/characters" {
		writeJSON(w, 200, map[string]any{"revision": revision, "characters": cast})
		return
	}
	if state == "disabled" {
		reject(403, "integration_disabled", 0)
		return
	}
	writeJSON(w, 200, map[string]any{"api_version": 1, "application": "comm-relay", "capabilities": []string{"character_dialogue"}, "ready": state == "ready", "state": state, "scene": scene, "characters_revision": revision, "limits": map[string]int{"input_max_chars": a.Limits.InputMaxChars, "cooldown_seconds": e.Cooldown, "requests_per_hour": e.Hourly}})
}
func (h *externalHandler) address(w http.ResponseWriter, r *http.Request, reject func(int, string, int, ...any)) {
	var in struct {
		ID     string `json:"request_id"`
		Target string `json:"character_id"`
		Text   string `json:"text"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 65536))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&in) != nil || decoder.Decode(new(any)) != io.EOF || !requestID.MatchString(in.ID) || in.Target == "" || strings.TrimSpace(in.Text) == "" {
		reject(400, "invalid_text", 0)
		return
	}
	decision, err := h.opts.AIMessages.DecideExternal(r.Context(), in.ID, in.Target, in.Text)
	fields := []any{"request_id", in.ID}
	if decision.CharacterID != "" {
		fields = append(fields, "character_id", decision.CharacterID)
	}
	if decision.Phase != "" {
		fields = append(fields, "phase", decision.Phase)
	}
	job := decision.Job
	if err != nil {
		code := aimessage.AdmissionReason(err)
		status := 409
		switch code {
		case "invalid_text":
			status = 400
		case "integration_disabled":
			status = 403
		case "cooldown", "hourly_limit", "queue_full":
			status = 429
		case "character_not_configured":
			code = "character_unavailable"
		case "scene_closing":
			code = "scene_busy"
		case "request_conflict", "character_unavailable", "external_paused", "paused", "scene_busy":
		default:
			status = 503
			code = "provider_unavailable"
		}
		reject(status, code, aimessage.AdmissionWaitMS(err), fields...)
		return
	}
	result := "accepted"
	if job.State == "duplicate" {
		result = "duplicate"
		observability.Default.RecordAIMessage("external_duplicate")
	} else {
		observability.Default.RecordAIMessage("external_accepted")
	}
	fields = append(fields, "result", result, "http_status", 202, "job_id", job.ID)
	clog.Info(r.Context(), "External address", fields...)
	writeJSON(w, 202, map[string]string{"status": "accepted", "job_id": job.ID, "character_id": in.Target})
}
