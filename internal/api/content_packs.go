package api

import (
	"encoding/json"
	"mime"
	"net"
	"net/http"
	"net/url"
	"path/filepath"
	"strings"
	"sync"

	"github.com/mechastrider/comm-relay/internal/contentpack"
	"github.com/mechastrider/comm-relay/internal/packimport"
)

// Serialize pack operations against operator edits while streaming requests continue.
func coordinatePackWrites(next http.Handler) http.Handler {
	var mu sync.RWMutex
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/packs/") {
			mu.Lock()
			defer mu.Unlock()
		} else if r.Method == http.MethodPost && editsPackContent(r.URL.Path) {
			mu.RLock()
			defer mu.RUnlock()
		}
		next.ServeHTTP(w, r)
	})
}

// Keep unrelated live moderation and reward actions available during repository transfers.
func editsPackContent(path string) bool {
	switch path {
	case "/api/config/update", "/api/greetings/update", "/api/overlay/assets/delete":
		return true
	}
	for _, catalog := range []string{"commands", "awards", "progression/levels", "progression/achievements"} {
		for _, op := range []string{"create", "update", "delete"} {
			if path == "/api/"+catalog+"/"+op {
				return true
			}
		}
	}
	return false
}
func packHandler(opts Options) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// This endpoint accesses operator-selected local directories. Require a loopback
		// client and host, JSON, and a same-origin browser request (also prevents DNS rebinding).
		host := func(s string) string {
			h, _, e := net.SplitHostPort(s)
			if e == nil {
				return h
			}
			return s
		}
		origin := r.Header.Get("Origin")
		u, e := url.Parse(origin)
		mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		localHost := host(r.Host)
		hostAllowed := net.ParseIP(localHost).IsLoopback() || strings.EqualFold(localHost, "localhost")
		if !net.ParseIP(host(r.RemoteAddr)).IsLoopback() || !hostAllowed || mt != "application/json" || (origin != "" && (e != nil || u.Host != r.Host || u.Scheme != "http")) {
			writeError(w, http.StatusForbidden, "local same-origin JSON request required")
			return
		}
		if opts.ViewerStore == nil {
			writeError(w, 503, "profile unavailable")
			return
		}
		var input contentpack.Options
		d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10))
		d.DisallowUnknownFields()
		if err := d.Decode(&input); err != nil {
			writeError(w, 400, "invalid pack request")
			return
		}
		input.Action = strings.TrimPrefix(r.URL.Path, "/api/packs/")
		if !filepath.IsAbs(input.Dir) {
			writeError(w, 400, "choose an absolute directory path")
			return
		}
		if !input.DryRun && input.Expected == "" {
			writeError(w, 400, "preview required")
			return
		}
		p := &contentpack.Profile{DB: opts.ViewerStore, Config: opts.Store, Paths: packimport.ResolveConfigPaths(filepath.Dir(opts.Store.Path()))}
		result, err := contentpack.Run(r.Context(), p, input)
		if err != nil {
			writeError(w, 400, err.Error())
			return
		}
		if input.Action == "import" && !input.DryRun && opts.AIMessages != nil {
			opts.AIMessages.Sync(r.Context())
		}
		writeJSON(w, 200, result)
	}
}
