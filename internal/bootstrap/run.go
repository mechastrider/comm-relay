package bootstrap

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"
	"github.com/pior/runnable"

	"github.com/mechastrider/comm-relay/internal/logging"
)

// Options configures process startup.
type Options struct {
	simulationSource string
	ConfigPath       string
	Desktop          bool
	SecretsDir       string
	SecretEnv        []string
	Addr             string
	WebRoot          string
	Debug            bool
}

// WithChatSimulator uses the normal port and a persistent child profile for test activity.
func (opts Options) WithChatSimulator() Options {
	if opts.ConfigPath == "" {
		opts.ConfigPath = "config.json"
	}
	opts.simulationSource = opts.ConfigPath
	opts.ConfigPath = filepath.Join(filepath.Dir(opts.ConfigPath), "chat-simulator", "config.json")
	opts.Addr = ""
	opts.SecretsDir = ""
	opts.SecretEnv = nil
	return opts
}

// Run wires config, event bus, WebSocket hub, HTTP API, and connectors, then blocks until shutdown.
func Run(opts Options) error {
	logging.SetupStderr(opts.Debug)

	app, err := New(opts)
	if err != nil {
		clog.Errorf(context.Background(), "initialize app: %w", err)
		return err
	}

	snapshot := app.Config.Snapshot()
	cfg := &snapshot
	logSession, err := logging.Setup(cfg.Logging, opts.ConfigPath, opts.Debug)
	if err != nil {
		clog.Warn(context.Background(), "session log file unavailable", slog.Any("error", err))
	}
	defer func() {
		if closeErr := logSession.Close(); closeErr != nil {
			clog.Warn(context.Background(), "close session log", slog.Any("error", closeErr))
		}
	}()
	logging.LogSessionStarted(context.Background(), logSession)
	runnable.SetLogger(slog.Default())

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if err := app.Start(ctx); err != nil {
		return errors.Errorf("start app: %w", err)
	}

	app.LogStartup(ctx, opts.ConfigPath, opts.WebRoot, logSession.FilePath())

	<-ctx.Done()

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	if err := app.Stop(shutdownCtx); err != nil {
		return errors.Errorf("stop app: %w", err)
	}

	clog.Info(context.Background(), "comm-relay stopped")
	return nil
}
