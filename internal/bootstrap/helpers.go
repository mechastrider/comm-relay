package bootstrap

import (
	"context"
	"log/slog"
	"os"
	"path/filepath"

	"github.com/muonsoft/clog"
)

func logStartup(ctx context.Context, addr, configPath, webRoot, logFile string, simulateChat bool) {
	connectors := "twitch, youtube, vk, goodgame"
	if simulateChat {
		connectors = "simulator"
		clog.Info(ctx, "test chat ready", slog.String("url", "http://"+addr+"/simulator/"))
	}

	webSource := "embedded"
	if webRoot != "" {
		webSource = webRoot
	}

	args := []any{
		slog.String("addr", addr),
		slog.String("config_path", configPath),
		slog.String("web_source", webSource),
		slog.String("connectors", connectors),
	}
	if logFile != "" {
		args = append(args, slog.String("log_file", logFile))
	}

	clog.Info(ctx, "starting comm-relay", args...)
}

func validateWebRoot(root string) error {
	if !fileExists(filepath.Join(root, "admin", "index.html")) {
		return os.ErrNotExist
	}
	if !fileExists(filepath.Join(root, "dock", "index.html")) {
		return os.ErrNotExist
	}
	if !fileExists(filepath.Join(root, "overlay", "index.html")) {
		return os.ErrNotExist
	}
	if !fileExists(filepath.Join(root, "leaderboard", "index.html")) {
		return os.ErrNotExist
	}

	return nil
}

func fileExists(path string) bool {
	st, err := os.Stat(path)
	return err == nil && !st.IsDir()
}
