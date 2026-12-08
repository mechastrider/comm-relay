package api

import (
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"

	"github.com/muonsoft/errors"

	webstatic "github.com/mechastrider/comm-relay/web"
)

type staticRoots struct {
	simulator   fs.FS
	admin       fs.FS
	dock        fs.FS
	overlay     fs.FS
	leaderboard fs.FS
	alert       fs.FS
	recap       fs.FS
	shared      fs.FS
}

func resolveStaticRoots(webRoot string) (staticRoots, error) {
	if webRoot != "" {
		return staticRootsFromDisk(webRoot)
	}

	admin, err := fs.Sub(webstatic.FS, "admin/dist")
	if err != nil {
		return staticRoots{}, errors.Errorf("embedded admin assets: %w", err)
	}
	dock, err := fs.Sub(webstatic.FS, "dock")
	if err != nil {
		return staticRoots{}, errors.Errorf("embedded dock assets: %w", err)
	}
	overlay, err := fs.Sub(webstatic.FS, "overlay")
	if err != nil {
		return staticRoots{}, errors.Errorf("embedded overlay assets: %w", err)
	}
	leaderboard, err := fs.Sub(webstatic.FS, "leaderboard")
	if err != nil {
		return staticRoots{}, errors.Errorf("embedded leaderboard assets: %w", err)
	}
	alert, err := fs.Sub(webstatic.FS, "alert")
	if err != nil {
		return staticRoots{}, errors.Errorf("embedded alert assets: %w", err)
	}
	recap, err := fs.Sub(webstatic.FS, "recap")
	if err != nil {
		return staticRoots{}, errors.Errorf("embedded recap assets: %w", err)
	}
	shared, err := fs.Sub(webstatic.FS, "shared")
	if err != nil {
		return staticRoots{}, errors.Errorf("embedded shared assets: %w", err)
	}

	simulator, err := fs.Sub(webstatic.FS, "simulator")
	if err != nil {
		return staticRoots{}, err
	}
	return staticRoots{simulator: simulator, admin: admin, dock: dock, overlay: overlay, leaderboard: leaderboard, alert: alert, recap: recap, shared: shared}, nil
}

func staticRootsFromDisk(webRoot string) (staticRoots, error) {
	adminDir := filepath.Join(webRoot, "admin", "dist")
	if _, err := os.Stat(filepath.Join(adminDir, "index.html")); err != nil {
		return staticRoots{}, errors.Errorf("compiled admin is missing; run npm ci && npm run build from the repository root: %w", err)
	}

	dockDir := filepath.Join(webRoot, "dock")
	if _, err := os.Stat(filepath.Join(dockDir, "index.html")); err != nil {
		return staticRoots{}, err
	}

	overlayDir := filepath.Join(webRoot, "overlay")
	if _, err := os.Stat(filepath.Join(overlayDir, "index.html")); err != nil {
		return staticRoots{}, err
	}

	leaderboardDir := filepath.Join(webRoot, "leaderboard")
	if _, err := os.Stat(filepath.Join(leaderboardDir, "index.html")); err != nil {
		return staticRoots{}, err
	}

	alertDir := filepath.Join(webRoot, "alert")
	if _, err := os.Stat(filepath.Join(alertDir, "index.html")); err != nil {
		return staticRoots{}, err
	}

	recapDir := filepath.Join(webRoot, "recap")
	if _, err := os.Stat(filepath.Join(recapDir, "index.html")); err != nil {
		return staticRoots{}, err
	}

	sharedDir := filepath.Join(webRoot, "shared")
	if _, err := os.Stat(filepath.Join(sharedDir, "chat-render.js")); err != nil {
		return staticRoots{}, err
	}

	return staticRoots{
		simulator:   os.DirFS(filepath.Join(webRoot, "simulator")),
		admin:       os.DirFS(adminDir),
		dock:        os.DirFS(dockDir),
		overlay:     os.DirFS(overlayDir),
		leaderboard: os.DirFS(leaderboardDir),
		alert:       os.DirFS(alertDir),
		recap:       os.DirFS(recapDir),
		shared:      os.DirFS(sharedDir),
	}, nil
}

func serveFSFile(w http.ResponseWriter, r *http.Request, fsys fs.FS, name string) {
	file, err := fsys.Open(name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer func() { _ = file.Close() }()

	stat, err := file.Stat()
	if err != nil {
		http.Error(w, "cannot stat file", http.StatusInternalServerError)
		return
	}

	reader, ok := file.(io.ReadSeeker)
	if !ok {
		http.Error(w, "cannot read file", http.StatusInternalServerError)
		return
	}

	http.ServeContent(w, r, name, stat.ModTime(), reader)
}
