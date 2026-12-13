package api

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"time"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/store"
)

func (h *Hub) timerChanged() {
	if h != nil {
		h.Broadcast([]byte(`{"type":"stream_timer_changed"}`))
	}
}

func (h *viewersHandler) handleStreamTimer(w http.ResponseWriter, r *http.Request) {
	if h.viewerStore == nil {
		writeError(w, http.StatusServiceUnavailable, "viewer store unavailable")
		return
	}
	var timer store.StreamTimer
	var err error
	if r.Method == http.MethodPost {
		var action store.TimerAction
		d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192))
		d.DisallowUnknownFields()
		if d.Decode(&action) != nil || rejectTrailingJSON(d) != nil {
			writeError(w, http.StatusBadRequest, "invalid timer action")
			return
		}
		timer, err = h.viewerStore.UpdateStreamTimer(action, time.Now())
		if err == nil {
			h.hub.timerChanged()
			clog.Info(r.Context(), "stream timer committed", slog.String("action", action.Action))
		}
	} else {
		timer, err = h.viewerStore.StreamTimer()
	}
	switch {
	case errors.Is(err, store.ErrTimerInput):
		writeError(w, http.StatusBadRequest, "invalid timer action")
	case errors.Is(err, store.ErrTimerConflict):
		writeError(w, http.StatusConflict, "stream timer changed")
	case err != nil:
		clog.Errorf(r.Context(), "stream timer: %w", err)
		writeError(w, http.StatusInternalServerError, "stream timer unavailable")
	default:
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(w, http.StatusOK, timer)
	}
}
