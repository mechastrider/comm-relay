package api

import (
	"net/http"
	"slices"
	"time"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/store"
)

type simulatorResetRequest struct {
	Scope     string `json:"scope"`
	Actor     string `json:"actor"`
	Confirmed bool   `json:"confirmed"`
}

func resetSimulator(opts Options, contracts *viewerContractsHandler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !localJSONRequest(r) {
			writeError(w, http.StatusForbidden, "local same-origin JSON request required")
			return
		}
		input, ok := decodeProgressionRequest[simulatorResetRequest](w, r)
		if !ok {
			return
		}
		all := input.Scope == "all" && input.Actor == ""
		_, known := simulatorActors[input.Actor]
		viewer := input.Scope == "viewer" && known
		if !input.Confirmed || (!all && !viewer) {
			writeError(w, http.StatusUnprocessableEntity, "select and confirm a reset scope")
			return
		}
		if opts.ViewerStore == nil {
			writeError(w, http.StatusServiceUnavailable, "simulator unavailable")
			return
		}
		h := opts.History
		h.simulationMu.Lock()
		defer h.simulationMu.Unlock()
		now := time.Now()
		reset := func() error {
			if all {
				return opts.ViewerStore.ResetSimulation(now)
			}
			return opts.ViewerStore.ResetSimulatorViewer(input.Actor)
		}
		var err error
		if opts.StreamRecap != nil {
			_, err = opts.StreamRecap.HideAfter(reset)
		} else {
			err = reset()
		}
		if errors.Is(err, store.ErrSimulatorMerged) {
			writeError(w, http.StatusConflict, "viewer has merged identities")
			return
		}
		if err != nil {
			progressionServerError(w, r, "reset simulation", err)
			return
		}
		if all {
			opts.Hub.timerChanged()
		}
		if h.resetAt == nil {
			h.resetAt = make(map[string]time.Time)
		}
		for actor := range simulatorActors {
			if all || actor == input.Actor {
				h.resetAt[actor] = now
			}
		}
		if opts.Hub.matcher != nil {
			opts.Hub.matcher.ResetSimulatorCooldowns(input.Actor)
		}
		for _, msg := range h.removeSimulatorMessages(input.Actor) {
			payload, encodeErr := messageDeletedWirePayload(msg.Platform, msg.ID)
			if encodeErr != nil {
				clog.Errorf(r.Context(), "encode simulator message removal: %w", encodeErr)
				continue
			}
			opts.Hub.Broadcast(payload)
		}
		if all {
			if current := contracts.presentation.Current().Contract; current != nil {
				contracts.resumeLeaderboardVisibility(r.Context())
				if !contracts.broadcastContractState(w, r, contracts.presentation.Clear(current.ID)) {
					return
				}
			}
		}
		contracts.leaderboardPublisher.FlushNow()
		clog.Info(r.Context(), "simulation reset", "scope", input.Scope, "actor", input.Actor)
		writeJSON(w, http.StatusOK, map[string]bool{"reset": true})
	}
}

func (h *MessageHistory) removeSimulatorMessages(actor string) []bus.ChatMessage {
	var removed []bus.ChatMessage
	matches := func(msg bus.ChatMessage) bool {
		return msg.Platform == "simulator" && (actor == "" || msg.UserID == actor)
	}
	h.mu.Lock()
	h.messages = slices.DeleteFunc(h.messages, func(msg bus.ChatMessage) bool {
		if !matches(msg) {
			return false
		}
		removed = append(removed, msg)
		return true
	})
	h.hiddenMessages = slices.DeleteFunc(h.hiddenMessages, matches)
	h.mu.Unlock()
	if h.OnHidden != nil {
		h.OnHidden()
	}
	return removed
}
