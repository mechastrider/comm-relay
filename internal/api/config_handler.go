package api

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"strings"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/leaderboard"
	"github.com/mechastrider/comm-relay/internal/store"
)

type configHandler struct {
	ai                    *aimessage.Service
	store                 *config.Store
	viewerStore           *store.Store
	hub                   *Hub
	leaderboardPublisher  *LeaderboardPublisher
	leaderboardVisibility *leaderboard.Controller
}

func newConfigHandler(store *config.Store, hub *Hub, leaderboardPublisher *LeaderboardPublisher) *configHandler {
	return &configHandler{
		store:                store,
		hub:                  hub,
		leaderboardPublisher: leaderboardPublisher,
	}
}

var errConfigChanged = errors.New("configuration changed")

// Only public data contributes to the validator. Token rotations stay private.
func publicConfigTag(body []byte) string {
	sum := sha256.Sum256(body)
	return "\"" + hex.EncodeToString(sum[:]) + "\""
}

func (h *configHandler) handleGet(w http.ResponseWriter, r *http.Request) {
	snapshot := h.store.Snapshot().Public()
	body, err := json.Marshal(snapshot)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "cannot encode current settings")
		return
	}
	w.Header().Set("ETag", publicConfigTag(body))
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, snapshot)
}

func (h *configHandler) handleUpdate(w http.ResponseWriter, r *http.Request) {
	aiConfigurationMu.Lock()
	defer aiConfigurationMu.Unlock()
	ctx := r.Context()

	prev := h.store.Snapshot()
	// Existing settings may contain a large imported dictionary. Clients can
	// submit the whole public snapshot even when changing a single setting.
	current, err := json.Marshal(prev.Public())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "cannot encode current settings")
		return
	}
	expected := r.Header.Get("If-Match")
	if expected != "" && expected != publicConfigTag(current) {
		writeError(w, http.StatusPreconditionFailed, errConfigChanged.Error())
		return
	}
	limit := int64(len(current)) + 1<<20
	body, err := io.ReadAll(io.LimitReader(r.Body, limit+1))
	if int64(len(body)) > limit {
		writeError(w, http.StatusRequestEntityTooLarge, "configuration update too large")
		return
	}
	if err != nil {
		clog.Errorf(ctx, "read config body: %w", err)
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	incoming := config.Config{
		AutoStartStream: prev.AutoStartStream,
		GoodGame:        prev.GoodGame,
		Features:        prev.Features,
		AIMessages:      config.DefaultAIMessages(),
	}
	if prev.AIMessages.LLM.BaseURL != "" {
		incoming.AIMessages = prev.AIMessages.Clone()
	}
	incoming.Admin.CommandSoundEnabled = prev.Admin.CommandSoundEnabled
	if r.URL.Query().Get("partial") == "1" {
		incoming = prev
	}
	if fields := config.ValidateIncomingJSONFields(body); len(fields) > 0 {
		writeFieldErrors(w, http.StatusBadRequest, "Check the highlighted fields.", fields)
		return
	}
	incoming.AIMessages = incoming.AIMessages.Clone()
	if err := json.Unmarshal(body, &incoming); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON")
		return
	}

	// Merge each interactive form against the current configuration under
	// aiConfigurationMu, including saves originating from different clients.
	if section := r.URL.Query().Get("ai_section"); section != "" {
		submitted := incoming
		incoming = prev
		if kind, ok := strings.CutPrefix(section, "reaction-"); ok && config.ValidReaction(kind) {
			if incoming.AIMessages.Reactions == nil {
				incoming.AIMessages.Reactions = map[string]config.AIReaction{}
			}
			incoming.AIMessages.Reactions[kind] = submitted.AIMessages.Reactions[kind]
		} else {
			switch section {
			case "dictionaries":
				incoming.AIMessages.Dictionaries = submitted.AIMessages.Dictionaries
				incoming.AIMessages.Articles = submitted.AIMessages.Articles
			case "keyword-rules":
				incoming.AIMessages.KeywordRules = submitted.AIMessages.KeywordRules
			case "providers":
				incoming.AIMessages.LLM, incoming.AIMessages.TTS = submitted.AIMessages.LLM, submitted.AIMessages.TTS
			case "host":
				incoming.AIMessages.HostID = submitted.AIMessages.HostID
			case "reactions":
				incoming.AIMessages.Reactions = submitted.AIMessages.Reactions
			case "cast":
				incoming.AIMessages.Characters = submitted.AIMessages.Characters
				incoming.AIMessages.Commands = submitted.AIMessages.Commands
			case "commands":
				incoming.AIMessages.Commands = submitted.AIMessages.Commands
			case "characters":
				incoming.AIMessages.Characters = submitted.AIMessages.Characters
				mergeSpeechEligibility(incoming.AIMessages.Characters, prev.AIMessages.Characters)
			case "speech":
				incoming.AIMessages.Moderation = submitted.AIMessages.Moderation
				incoming.AIMessages.Dialogue = submitted.AIMessages.Dialogue
				incoming.AIMessages.SecondaryCheck = submitted.AIMessages.SecondaryCheck
				incoming.AIMessages.External = submitted.AIMessages.External
				incoming.AIMessages.StreamContext = submitted.AIMessages.StreamContext
				incoming.AIMessages.Denylist = submitted.AIMessages.Denylist
				incoming.AIMessages.Limits = submitted.AIMessages.Limits
				incoming.AIMessages.ChatContext = submitted.AIMessages.ChatContext
			case "stop":
				incoming.AIMessages.Paused = true
			default:
				writeError(w, http.StatusBadRequest, "unknown interactive settings section")
				return
			}
		}
	}

	// Only explicit service actions change the persisted stop. An older settings
	// form may have been opened before the operator stopped speech in OBS.
	if r.URL.Query().Get("ai_section") != "stop" {
		incoming.AIMessages.Paused = prev.AIMessages.Paused
	}
	incoming.MergeYouTubeOAuthFrom(prev)
	incoming.MergeNetworkSOCKS5From(prev)
	incoming.MergeOverlayPresetsFrom(prev, overlayPresetsPresent(body))
	if !leaderboardVisibilityPresent(body) {
		incoming.LeaderboardVisibility = prev.LeaderboardVisibility
	}
	if !loggingPresent(body) {
		incoming.Logging = prev.Logging
	}
	incoming.ApplyDefaults()
	incoming.AIMessages.SetCharacterChatNames()

	if h.ai != nil {
		if err := h.ai.ValidateConfig(incoming); err != nil {
			aiError(w, r, err)
			return
		}
	}
	if err := h.store.Mutate(func(current *config.Config) error {
		if expected != "" {
			live, err := json.Marshal(current.Public())
			if err != nil {
				return errors.Errorf("encode public settings: %w", err)
			}
			if publicConfigTag(live) != expected {
				return errConfigChanged
			}
		}
		// Preserve token rotations that happened while decoding the operator form.
		if incoming.YouTube.OAuth.AccessToken == prev.YouTube.OAuth.AccessToken {
			incoming.YouTube.OAuth.AccessToken = current.YouTube.OAuth.AccessToken
		}
		if incoming.YouTube.OAuth.RefreshToken == prev.YouTube.OAuth.RefreshToken {
			incoming.YouTube.OAuth.RefreshToken = current.YouTube.OAuth.RefreshToken
		}
		if incoming.YouTube.OAuth.Expiry.Equal(prev.YouTube.OAuth.Expiry) {
			incoming.YouTube.OAuth.Expiry = current.YouTube.OAuth.Expiry
		}
		if incoming.YouTube.OAuth.TokenType == prev.YouTube.OAuth.TokenType {
			incoming.YouTube.OAuth.TokenType = current.YouTube.OAuth.TokenType
		}
		incoming.AIMessages.Episodes = current.AIMessages.Episodes
		incoming.AIMessages.ScenePolicy = current.AIMessages.ScenePolicy
		*current = incoming
		return nil
	}); err != nil {
		if errors.Is(err, errConfigChanged) {
			writeError(w, http.StatusPreconditionFailed, errConfigChanged.Error())
			return
		}
		if fields := config.ValidationFields(err); len(fields) > 0 {
			writeFieldErrors(w, http.StatusBadRequest, "Check the highlighted fields.", fields)
			return
		}
		if errors.Is(err, config.ErrInvalidConfig) {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		clog.Errorf(ctx, "replace config: %w", err)
		writeError(w, http.StatusInternalServerError, "failed to save settings")
		return
	}

	if h.ai != nil {
		h.ai.Sync(ctx)
	}
	saved := h.store.Snapshot()
	if h.viewerStore != nil {
		changed, syncErr := h.viewerStore.SyncChannelOwners(channelAccounts(saved))
		if syncErr != nil {
			clog.Errorf(ctx, "sync channel owners: %w", syncErr)
		} else if changed {
			clog.Info(ctx, "channel accounts omitted from leaderboard")
		}
	}
	if h.hub != nil {
		payload, err := overlaySettingsWirePayload(saved)
		if err != nil {
			clog.Errorf(ctx, "overlay settings wire payload: %w", err)
		} else {
			h.hub.broadcast(payload)
		}
	}
	if h.leaderboardPublisher != nil {
		h.leaderboardPublisher.FlushNow()
	}
	if h.leaderboardVisibility != nil {
		if _, err := h.leaderboardVisibility.PolicyChanged(ctx); err != nil {
			clog.Errorf(ctx, "apply leaderboard visibility settings: %w", err)
		}
	}

	writeJSON(w, http.StatusOK, saved.Public())
}

func channelAccounts(cfg config.Config) store.ChannelAccounts {
	return store.NewChannelAccounts(cfg.Twitch.Channel, cfg.YouTube.ChannelHandle, cfg.VK.Channel)
}

func overlayPresetsPresent(data []byte) bool {
	var doc struct {
		Overlay *struct {
			Presets *json.RawMessage `json:"presets"`
		} `json:"overlay"`
	}
	if err := json.Unmarshal(data, &doc); err != nil {
		return false
	}
	return doc.Overlay != nil && doc.Overlay.Presets != nil
}

func leaderboardVisibilityPresent(data []byte) bool {
	var doc struct {
		LeaderboardVisibility *json.RawMessage `json:"leaderboard_visibility"`
	}
	if err := json.Unmarshal(data, &doc); err != nil {
		return false
	}
	return doc.LeaderboardVisibility != nil
}

func loggingPresent(data []byte) bool {
	var doc struct {
		Logging *json.RawMessage `json:"logging"`
	}
	if err := json.Unmarshal(data, &doc); err != nil {
		return false
	}
	return doc.Logging != nil
}

func mergeSpeechEligibility(characters, source []config.AICharacter) {
	for i, ch := range characters {
		for _, entry := range source {
			if entry.ID == ch.ID {
				characters[i].SpeechDisabled = entry.SpeechDisabled
				break
			}
		}
	}
}
