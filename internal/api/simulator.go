package api

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/muonsoft/clog"

	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/store"
)

var simulatorActors = map[string]string{"alice": "Alice", "boris": "Boris", "sam": "Sam"}

func sendSimulatedMessage(events *bus.Bus) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {
		if !localJSONRequest(r) {
			writeError(w, http.StatusForbidden, "local same-origin JSON request required")
			return
		}
		var input struct {
			Nickname string `json:"nickname"`
			Actor    string `json:"actor"`
			Message  string `json:"message"`
		}
		decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&input); err != nil || rejectTrailingJSON(decoder) != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		name, ok := simulatorActors[input.Actor]
		message := strings.TrimSpace(input.Message)
		if !ok || message == "" || utf8.RuneCountInString(message) > 500 {
			writeError(w, http.StatusUnprocessableEntity, "select a viewer and enter 1 to 500 characters")
			return
		}
		username := input.Actor
		if nickname := strings.TrimSpace(input.Nickname); nickname != "" {
			if utf8.RuneCountInString(nickname) > 64 {
				writeError(w, http.StatusUnprocessableEntity, "nickname must be 64 characters or fewer")
				return
			}
			username, name = nickname, nickname
		}
		msg := bus.ChatMessage{
			Platform:    "simulator",
			Room:        "simulator",
			ID:          uuid.NewString(),
			UserID:      input.Actor,
			Username:    username,
			DisplayName: name,
			Message:     message,
			Timestamp:   time.Now().UTC(),
		}
		if err := events.Publish(bus.ChatMessageReceived(msg)); err != nil {
			clog.Errorf(r.Context(), "publish simulator message: %w", err)
			writeError(w, http.StatusServiceUnavailable, "chat unavailable")
			return
		}
		clog.Debug(r.Context(), "chat message published", slog.String("platform", msg.Platform), slog.String("message_id", msg.ID), slog.String("user_id", msg.UserID))
		writeJSON(w, http.StatusAccepted, map[string]string{"id": msg.ID})
	}
}

func (h *progressionHandler) simulateUnlock(w http.ResponseWriter, r *http.Request) {
	if !localJSONRequest(r) {
		writeError(w, http.StatusForbidden, "local same-origin JSON request required")
		return
	}
	if !h.available(w) {
		return
	}
	input, ok := decodeProgressionRequest[struct {
		Actor         string `json:"actor"`
		Nickname      string `json:"nickname"`
		AchievementID string `json:"achievement_id"`
	}](w, r)
	if !ok {
		return
	}
	name, valid := simulatorActors[input.Actor]
	nickname := strings.TrimSpace(input.Nickname)
	if !valid || utf8.RuneCountInString(nickname) > 64 || input.AchievementID == "" {
		writeError(w, http.StatusUnprocessableEntity, "invalid viewer or achievement")
		return
	}
	if nickname != "" {
		name = nickname
	}
	settings, err := h.viewerStore.GetProgressionAlertSettings()
	if err != nil {
		progressionServerError(w, r, "load simulator presentation", err)
		return
	}
	unlock, err := h.viewerStore.SimulateAchievement(input.Actor, name, input.AchievementID, time.Now().UTC())
	if err != nil {
		progressionMutationError(w, r, "simulate achievement", err)
		return
	}
	payload, _, err := viewerProgressionWirePayload(unlock.ViewerID, name, "", store.ProgressionResultBundle{}, false, []store.AchievementUnlock{*unlock}, settings)
	if err != nil {
		progressionServerError(w, r, "encode simulator unlock", err)
		return
	}
	h.hub.Broadcast(payload)
	clog.Info(r.Context(), "simulator achievement opened", "viewer_id", unlock.ViewerID, "achievement_id", unlock.AchievementID)
	writeJSON(w, http.StatusOK, map[string]string{"viewer_id": unlock.ViewerID})
}
