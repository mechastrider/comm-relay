package api

import (
	"encoding/json"
	"net/http"
	"net/url"
	"strings"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/credentials"
)

func (h *configHandler) providerCredential(w http.ResponseWriter, r *http.Request) {
	// Require JSON and reject credential changes from cross-origin browser requests.
	origin := r.Header.Get("Origin")
	if origin != "" {
		u, err := url.Parse(origin)
		if err != nil || u.Host != r.Host {
			writeError(w, 403, "origin mismatch")
			return
		}
	}
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		writeError(w, 415, "JSON required")
		return
	}
	var req struct{ Slot, Endpoint, Value, Action string }
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384)).Decode(&req) != nil || (req.Slot != credentials.LLM && req.Slot != credentials.TTS) {
		writeError(w, 400, "invalid credential")
		return
	}
	aiConfigurationMu.Lock()
	defer aiConfigurationMu.Unlock()
	vault := h.store.Credentials
	if vault == nil {
		writeError(w, 503, "credential storage unavailable")
		return
	}
	cfg := h.store.Snapshot()
	provider := cfg.AIMessages.LLM
	if req.Slot == credentials.TTS {
		provider = cfg.AIMessages.TTS
	}
	if provider.BaseURL != req.Endpoint && req.Action == "status" {
		writeJSON(w, 200, map[string]string{"source": vault.Source(req.Slot), "state": "unsaved"})
		return
	}
	if provider.BaseURL != req.Endpoint {
		writeError(w, 409, "save the provider endpoint first")
		return
	}
	source := vault.Source(req.Slot)
	record := vault.ProviderSlot(req.Slot, req.Endpoint)
	switch req.Action {
	case "status":
	case "bind":
		if source == "desktop" || req.Value != "" {
			writeError(w, 400, "invalid binding")
			return
		}
		if v, err := vault.Get(record); err != nil || v == "" {
			writeError(w, 409, "service credential unavailable")
			return
		}
	case "replace", "delete":
		if source != "desktop" || (req.Action == "replace") != (req.Value != "") {
			writeError(w, 400, "invalid credential operation")
			return
		}
		if err := vault.Set(record, req.Value); err != nil {
			if errors.Is(err, credentials.ErrTooLarge) {
				writeError(w, 413, "credential exceeds the platform size limit")
				return
			}
			writeError(w, 503, "cannot update system credential")
			return
		}
	default:
		writeError(w, 400, "unknown action")
		return
	}
	if req.Action != "status" {
		endpoint := req.Endpoint
		if req.Action == "delete" {
			endpoint = ""
		}
		if err := h.viewerStore.BindProviderKey(req.Slot, endpoint); err != nil {
			writeError(w, 500, "cannot save binding")
			return
		}
	}
	value, err := vault.Get(record)
	state := "missing"
	if err != nil && !errors.Is(err, credentials.ErrMissing) {
		state = "unavailable"
	} else if value != "" {
		state = "unbound"
		if h.viewerStore.ProviderKeyBound(req.Slot, req.Endpoint) {
			state = "ready"
		}
	}
	writeJSON(w, 200, map[string]string{"source": source, "state": state})
}

// connectionCredential exposes storage state and explicit removal for settings forms.
func (h *configHandler) connectionCredential(w http.ResponseWriter, r *http.Request) {
	var req struct{ Slot, Action, Value string }
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		writeError(w, 415, "JSON required")
		return
	}
	if origin := r.Header.Get("Origin"); origin != "" {
		u, err := url.Parse(origin)
		if err != nil || u.Host != r.Host {
			writeError(w, 403, "origin mismatch")
			return
		}
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384)).Decode(&req) != nil || (req.Slot != credentials.Client && req.Slot != credentials.Proxy) {
		writeError(w, 400, "invalid credential")
		return
	}
	vault := h.store.Credentials
	if vault == nil {
		writeError(w, 503, "credential storage unavailable")
		return
	}
	aiConfigurationMu.Lock()
	defer aiConfigurationMu.Unlock()
	if (req.Action == "replace" && req.Value != "" || req.Action == "delete" && req.Value == "") && vault.Source(req.Slot) == "desktop" {
		if _, err := h.store.RefreshConnectionCredential(req.Slot); err != nil && !errors.Is(err, credentials.ErrMissing) {
			writeError(w, 503, "cannot confirm current credential")
			return
		}
		if err := h.store.Mutate(func(c *config.Config) error {
			if req.Slot == credentials.Proxy {
				c.Network.SOCKS5.Password = req.Value
				c.Network.SOCKS5.PasswordRequired = req.Value != ""
			} else {
				c.YouTube.OAuth = config.YouTubeOAuth{ClientID: c.YouTube.OAuth.ClientID, ClientSecret: req.Value}
			}
			return nil
		}); err != nil {
			if errors.Is(err, credentials.ErrTooLarge) {
				writeError(w, 413, "credential exceeds the platform size limit")
				return
			}
			writeError(w, 503, "cannot update system credential")
			return
		}
	} else if req.Action == "retry" && req.Slot == credentials.Client {
		_ = h.store.RetryYouTubeToken() // Pending state below retains the recovery action.
	} else if req.Action != "status" {
		writeError(w, 400, "invalid action")
		return
	}
	value, err := h.store.RefreshConnectionCredential(req.Slot)
	if req.Action == "replace" && (err != nil || value != req.Value) || req.Action == "delete" && !errors.Is(err, credentials.ErrMissing) {
		writeError(w, 503, "credential change could not be confirmed")
		return
	}
	if req.Slot == credentials.Client && err == nil {
		_, _ = h.store.RefreshConnectionCredential(credentials.Refresh)
	}
	state := "missing"
	if err != nil && !errors.Is(err, credentials.ErrMissing) {
		state = "unavailable"
	} else if value != "" {
		state = "ready"
	}
	if req.Slot == credentials.Client && h.store.YouTubeTokenPending() {
		state = "tokenPending"
	}
	writeJSON(w, 200, map[string]string{"source": vault.Source(req.Slot), "state": state})
}
