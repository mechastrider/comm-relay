package api

import (
	"encoding/json"
	"net/http"

	"github.com/mechastrider/comm-relay/internal/aimessage"
)

func (h aiMessagesHandler) registerScenes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/scenes", func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(w, 200, h.service.SceneLibrary())
	})
	mux.HandleFunc("GET /api/scenes/status", func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(w, 200, h.service.SceneStatus())
	})
	mux.HandleFunc("POST /api/scenes/save", func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		var l aimessage.SceneLibrary
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<20)).Decode(&l) != nil {
			writeError(w, 400, "Invalid library")
			return
		}
		aiConfigurationMu.Lock()
		err := h.service.SaveScenes(l)
		aiConfigurationMu.Unlock()
		if err != nil {
			aiError(w, r, err)
			return
		}
		writeJSON(w, 200, h.service.SceneLibrary())
	})
	mux.HandleFunc("GET /api/scenes/recordings", func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(w, 200, h.service.Recordings())
	})
	mux.HandleFunc("POST /api/scenes/recordings", func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		var cmd aimessage.RecordingCommand
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048)).Decode(&cmd) != nil {
			writeError(w, 400, "Invalid recording action")
			return
		}
		result, err := h.service.ControlRecordings(r.Context(), cmd)
		if err != nil {
			aiError(w, r, err)
			return
		}
		writeJSON(w, 200, result)
	})
	mux.HandleFunc("POST /api/scenes/accept-take", func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		var req struct {
			ID       string `json:"id"`
			Revision string `json:"revision"`
			Expected string `json:"expected"`
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil {
			writeError(w, 400, "Invalid recording")
			return
		}
		if err := h.service.AcceptTake(req.ID, req.Revision, req.Expected); err != nil {
			aiError(w, r, err)
			return
		}
		writeJSON(w, 200, h.service.SceneLibrary())
	})
	mux.HandleFunc("POST /api/scenes/generate", func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		var req struct {
			ID       string `json:"id"`
			Revision string `json:"revision"`
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil {
			writeError(w, 400, "Invalid recording")
			return
		}
		if err := h.service.GenerateTake(r.Context(), req.ID, req.Revision); err != nil {
			aiError(w, r, err)
			return
		}
		writeJSON(w, 200, h.service.SceneLibrary())
	})
	mux.HandleFunc("POST /api/scenes/control", func(w http.ResponseWriter, r *http.Request) {
		if !h.available(w) {
			return
		}
		var req struct {
			ID       string `json:"id"`
			Mode     string `json:"mode"`
			Action   string `json:"action"`
			Revision uint64 `json:"revision"`
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil {
			writeError(w, 400, "Invalid action")
			return
		}
		if err := h.service.Transition(r.Context(), req.Action, req.ID, req.Revision, req.Mode); err != nil {
			aiError(w, r, err)
			return
		}
		writeJSON(w, 200, h.service.SceneStatus())
	})
}
