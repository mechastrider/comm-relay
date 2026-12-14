package bootstrap

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/mechastrider/comm-relay/internal/packlock"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"
	"github.com/pior/runnable"

	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/api"
	"github.com/mechastrider/comm-relay/internal/avatarcache"
	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/command"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/connector/goodgame"
	"github.com/mechastrider/comm-relay/internal/connector/status"
	twitchconnector "github.com/mechastrider/comm-relay/internal/connector/twitch"
	vkconnector "github.com/mechastrider/comm-relay/internal/connector/vk"
	youtubeconnector "github.com/mechastrider/comm-relay/internal/connector/youtube"
	"github.com/mechastrider/comm-relay/internal/emote"
	"github.com/mechastrider/comm-relay/internal/emote/bttv"
	"github.com/mechastrider/comm-relay/internal/emote/ffz"
	"github.com/mechastrider/comm-relay/internal/emote/seventv"
	"github.com/mechastrider/comm-relay/internal/emote/ytemoji"
	"github.com/mechastrider/comm-relay/internal/leaderboard"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
	"github.com/mechastrider/comm-relay/internal/recap"
	"github.com/mechastrider/comm-relay/internal/runtime"
	"github.com/mechastrider/comm-relay/internal/store"
)

// App runs CommRelay HTTP services and connectors until stopped.
type App struct {
	simulateChat bool
	listenAddr   string
	sourceLock   *os.File
	profileLock  *os.File
	Config       *config.Store
	eventBus     *bus.Bus
	runner       runnable.Runnable
	viewerStore  *store.Store
	cancel       context.CancelFunc
	done         chan struct{}
	adminURL     string
	healthURL    string
	instanceID   string
}

// New wires config, event bus, WebSocket hub, HTTP API, and connectors without starting them.
func New(opts Options) (*App, error) {
	dir := filepath.Dir(opts.ConfigPath)
	lock, err := packlock.Profile(dir, false)
	if err != nil {
		return nil, err
	}
	owned := false
	defer func() {
		if !owned {
			_ = lock.Close()
		}
	}()
	simulate := opts.simulationSource != ""
	var sourceLock *os.File
	if simulate {
		sourceLock, err = packlock.Profile(filepath.Dir(opts.simulationSource), false)
		if err != nil {
			return nil, errors.Errorf("close the live instance before simulation: %w", err)
		}
		defer func() {
			if !owned {
				_ = sourceLock.Close()
			}
		}()
	}
	viewerStore, cfgStore, err := openProfile(opts)
	if err != nil {
		return nil, errors.Errorf("open profile: %w", err)
	}
	snapshot := cfgStore.Snapshot()
	cfg := &snapshot
	closeViewerStore := true
	defer func() {
		if closeViewerStore {
			if closeErr := viewerStore.Close(); closeErr != nil {
				clog.Warn(context.Background(), "close viewer store after bootstrap failure", slog.Any("error", closeErr))
			}
		}
	}()
	if changed, syncErr := viewerStore.SyncChannelOwners(store.NewChannelAccounts(cfg.Twitch.Channel, cfg.YouTube.ChannelHandle, cfg.VK.Channel)); syncErr != nil {
		return nil, errors.Errorf("sync channel owners: %w", syncErr)
	} else if changed {
		clog.Info(context.Background(), "channel accounts omitted from leaderboard")
	}

	addr := opts.Addr
	if addr == "" {
		addr = cfg.ListenAddr()
		if simulate {
			addr = "127.0.0.1" + addr
		}
	}

	webRoot := opts.WebRoot
	if webRoot != "" {
		if validateErr := validateWebRoot(webRoot); validateErr != nil {
			return nil, errors.Errorf("resolve web root: %w", validateErr)
		}
	}

	eventBus := bus.New(0)
	eventBus.SetHiddenAccountLookup(func(platform, id string) bool {
		hidden, lookupErr := viewerStore.ChatHidden(platform, id)
		if lookupErr != nil {
			clog.Errorf(context.Background(), "classify incoming chat account: %w", lookupErr)
			return true
		}
		return hidden
	})

	commandMatcher := command.NewMatcher(viewerStore)
	hub, err := api.NewHub(eventBus, commandMatcher, cfgStore, viewerStore)
	if err != nil {
		return nil, errors.Errorf("create websocket hub: %w", err)
	}
	_, activeContractErr := viewerStore.CurrentViewerContract()
	hasActiveContract := activeContractErr == nil
	if activeContractErr != nil && !errors.Is(activeContractErr, store.ErrViewerContractNotFound) {
		return nil, errors.Errorf("load active viewer contract for leaderboard visibility: %w", activeContractErr)
	}
	visibilityController, err := leaderboard.NewController(cfgStore, func(snapshot leaderboard.Snapshot) {
		if publishErr := eventBus.Publish(bus.LeaderboardVisibilityChanged(snapshot)); publishErr != nil && !errors.Is(publishErr, bus.ErrClosed) {
			clog.Errorf(context.Background(), "publish leaderboard visibility: %w", publishErr)
		}
	}, leaderboard.WithInitialPinned(hasActiveContract))
	if err != nil {
		return nil, errors.Errorf("create leaderboard visibility controller: %w", err)
	}

	history := api.NewMessageHistory(0)
	history.SetViewerStore(viewerStore)
	history.SetConfigStore(cfgStore)
	history.OnHidden = func() { hub.Broadcast([]byte(`{"type":"hidden_chat_updated"}`)) }
	statusRegistry := status.NewRegistry()
	runtimeInfo := runtime.NewInfo()
	emoteHTTP := emote.NewHTTPClient()
	emoteCache := emote.New(emote.Options{})
	ffzFetcher := ffz.New(emoteHTTP)
	emoteCache.RegisterFetcher(ffzFetcher)
	emoteCache.RegisterFetcher(bttv.New(emoteHTTP, ffzFetcher))
	emoteCache.RegisterFetcher(seventv.New(emoteHTTP, ffzFetcher))
	emoteEnricher := emote.NewEnricher(emoteCache)
	emoteRefresher := emote.NewRefresher(emoteCache, cfgStore)
	youtubeEmojiCatalog := ytemoji.NewCatalog()
	youtubeEmojiRefresher := ytemoji.NewRefresher(youtubeEmojiCatalog, emoteHTTP)

	leaderboardPublisher := api.NewLeaderboardPublisher(hub, viewerStore, cfgStore)
	recapController := recap.NewController(func(state recap.State) {
		hub.BroadcastStreamRecapState(state)
	})
	avatarWorker := avatarcache.NewWorker(viewerStore, overlayassets.DirForConfig(opts.ConfigPath))
	progressionReconciler := store.NewProgressionReconciler(viewerStore)
	viewerIngest := api.NewViewerIngest(viewerStore, cfgStore, leaderboardPublisher, commandMatcher, hub, avatarWorker, visibilityController)
	viewerIngest.SetRecapController(recapController)

	aiMessages, err := aimessage.New(cfgStore, viewerStore, hub.Broadcast, aimessage.Adapters{ReplyProgression: viewerIngest.PublishReplyProgression, ChatContext: history.CharacterChatContext})
	if err != nil {
		return nil, errors.Errorf("initialize AI messages: %w", err)
	}
	viewerIngest.SetAIMessages(aiMessages)
	viewerIngest.SetMessageHistory(history)
	var simulatorBus *bus.Bus
	if simulate {
		simulatorBus = eventBus
	}
	handler, err := api.NewHandler(api.Options{
		SimulatorBus:          simulatorBus,
		AIMessages:            aiMessages,
		WebRoot:               webRoot,
		Hub:                   hub,
		Store:                 cfgStore,
		ViewerStore:           viewerStore,
		LeaderboardPublisher:  leaderboardPublisher,
		History:               history,
		Registry:              statusRegistry,
		Runtime:               runtimeInfo,
		EmoteCache:            emoteCache,
		LeaderboardVisibility: visibilityController,
		StreamRecap:           recapController,
	})
	if err != nil {
		return nil, errors.Errorf("create handler: %w", err)
	}

	srv := &http.Server{
		Addr:              addr,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
	}

	const shutdownTimeout = 10 * time.Second
	mgr := runnable.NewManager(
		runnable.ProcessShutdownTimeout(shutdownTimeout),
		runnable.ServiceShutdownTimeout(shutdownTimeout),
	)
	mgr.RegisterService(
		runnable.Named("ai-messages", runnable.Func(aiMessages.Run)),
		runnable.Named("leaderboard-visibility", runnable.Func(visibilityController.Run)),
		runnable.Named("websocket-hub", runnable.Func(func(ctx context.Context) error {
			hub.Run(ctx)
			return nil
		})),
		runnable.Named("viewer-ingest", runnable.Func(func(ctx context.Context) error {
			defer leaderboardPublisher.Stop()
			viewerIngest.Run(ctx, eventBus)
			return nil
		})),
		runnable.Named("message-counter", runnable.Func(func(ctx context.Context) error {
			statusRegistry.RunMessageCounter(ctx, eventBus)
			return nil
		})),
		runnable.Named("emote-cache-maintenance", runnable.Func(func(ctx context.Context) error {
			emoteCache.RunMaintenance(ctx)
			return nil
		})),
		runnable.Named("avatar-cache", runnable.Func(func(ctx context.Context) error {
			avatarWorker.Run(ctx)
			return nil
		})),
	)

	processes := []runnable.Runnable{
		runnable.Named("http", runnable.HTTPServer(srv, runnable.DrainTimeout(shutdownTimeout))),
		runnable.Named("progression-reconciliation", runnable.Func(progressionReconciler.Run)),
	}

	if !simulate {
		mgr.RegisterService(
			runnable.Named("emote-cache-refresh", runnable.Func(func(ctx context.Context) error {
				emoteRefresher.Run(ctx)
				return nil
			})),
			runnable.Named("youtube-emoji-refresh", runnable.Func(func(ctx context.Context) error {
				youtubeEmojiRefresher.Run(ctx)
				return nil
			})),
		)
		twitchConn := twitchconnector.New(eventBus, cfgStore, statusRegistry, emoteEnricher)
		processes = append(processes, connectorRunnable("twitch", twitchConn.Run))

		youtubeConn := youtubeconnector.New(eventBus, cfgStore, statusRegistry, youtubeEmojiCatalog, emoteHTTP, youtubeEmojiRefresher)
		processes = append(processes, connectorRunnable("youtube", youtubeConn.Run))

		gg := goodgame.New(eventBus, cfgStore, statusRegistry)
		processes = append(processes, connectorRunnable("goodgame", gg.Run))
		vkConn := vkconnector.New(eventBus, cfgStore, statusRegistry)
		processes = append(processes, connectorRunnable("vk", vkConn.Run))
	}
	mgr.RegisterProcess(processes...)

	closeViewerStore = false
	owned = true
	return &App{simulateChat: simulate, listenAddr: addr, sourceLock: sourceLock, Config: cfgStore, profileLock: lock,
		eventBus:    eventBus,
		runner:      mgr,
		viewerStore: viewerStore,
		adminURL:    config.AdminBaseURLForListenAddr(addr, cfg),
		healthURL:   config.HealthURLForListenAddr(addr, cfg),
		instanceID:  runtimeInfo.InstanceID,
	}, nil
}

func connectorRunnable(name string, run func(context.Context) error) runnable.Runnable {
	return runnable.Named(name, runnable.Func(func(ctx context.Context) error {
		if err := run(ctx); err != nil {
			clog.Errorf(ctx, "%s connector stopped with error: %w", name, err)
		}
		return nil
	}))
}

// AdminURL is the loopback URL of the admin panel (trailing slash).
func (a *App) AdminURL() string {
	return a.adminURL
}

// Start runs background workers and waits until the HTTP health endpoint responds.
func (a *App) Start(ctx context.Context) error {
	if a.cancel != nil {
		return errors.New("app already started")
	}

	runCtx, cancel := context.WithCancel(ctx)
	a.cancel = cancel
	a.done = make(chan struct{})

	go func() {
		defer close(a.done)
		if err := a.runner.Run(runCtx); err != nil && runCtx.Err() == nil {
			clog.Errorf(runCtx, "manager stopped: %w", err)
		}
		a.eventBus.Close()
	}()

	return waitHTTPReady(runCtx, a.healthURL, a.instanceID, 30*time.Second)
}

// Stop cancels background workers and waits for shutdown.
func (a *App) Stop(ctx context.Context) error {
	if a.cancel != nil {
		a.cancel()

		select {
		case <-a.done:
			a.cancel = nil
		case <-ctx.Done():
			return errors.Errorf("stop app: %w", ctx.Err())
		}
	}

	if a.viewerStore != nil {
		if err := a.viewerStore.Close(); err != nil {
			return errors.Errorf("close viewer store: %w", err)
		}
		a.viewerStore = nil
	}
	if a.sourceLock != nil {
		_ = a.sourceLock.Close()
		a.sourceLock = nil
	}
	if a.profileLock != nil {
		_ = a.profileLock.Close()
		a.profileLock = nil
	}

	return nil
}

// LogStartup logs listen address and connector list after Start succeeds.
func (a *App) LogStartup(ctx context.Context, configPath, webRoot, logFile string) {
	logStartup(ctx, a.listenAddr, configPath, webRoot, logFile, a.simulateChat)
}
