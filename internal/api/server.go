package api

import (
	"net/http"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/connector/status"
	"github.com/mechastrider/comm-relay/internal/emote"
	"github.com/mechastrider/comm-relay/internal/leaderboard"
	"github.com/mechastrider/comm-relay/internal/recap"
	"github.com/mechastrider/comm-relay/internal/runtime"
	"github.com/mechastrider/comm-relay/internal/store"
)

// Options configures the HTTP handler.
type Options struct {
	SimulatorBus *bus.Bus
	AIMessages   *aimessage.Service
	// WebRoot overrides embedded static assets with files from disk (for local UI dev).
	WebRoot               string
	Hub                   *Hub
	Store                 *config.Store
	ViewerStore           *store.Store
	LeaderboardPublisher  *LeaderboardPublisher
	History               *MessageHistory
	Registry              *status.Registry
	Runtime               *runtime.Info
	EmoteCache            *emote.Cache
	LeaderboardVisibility *leaderboard.Controller
	StreamRecap           *recap.Controller
}

// NewHandler returns the root HTTP handler for CommRelay.
func NewHandler(opts Options) (http.Handler, error) {
	static, err := resolveStaticRoots(opts.WebRoot)
	if err != nil {
		return nil, errors.Errorf("resolve static assets: %w", err)
	}

	if opts.Hub == nil {
		return nil, errors.New("websocket hub is required")
	}
	if opts.Store == nil {
		return nil, errors.New("config store is required")
	}
	if opts.History == nil {
		return nil, errors.New("message history is required")
	}

	registry := opts.Registry
	if registry == nil {
		registry = status.NewRegistry()
	}

	if opts.SimulatorBus != nil {
		registry.SetConnection("simulator", status.StateConnected, "")
	}
	rt := opts.Runtime
	if rt == nil {
		rt = runtime.NewInfo()
	}

	configHandler := newConfigHandler(opts.Store, opts.Hub, nil)
	configHandler.viewerStore = opts.ViewerStore
	configHandler.ai = opts.AIMessages
	configHandler.leaderboardVisibility = opts.LeaderboardVisibility
	opts.Hub.SetLeaderboardVisibility(opts.LeaderboardVisibility)
	overlayAssets := newOverlayAssetsHandler(opts.Store, opts.ViewerStore)
	statusHandler := newStatusHandler(opts.Store, registry)
	diagnosticsHandler := newDiagnosticsHandler(opts.Store, registry, opts.Hub, rt, opts.EmoteCache)
	messagesHandler := newMessagesHandler(opts.History, opts.Hub, opts.ViewerStore)
	messagesHandler.ai = opts.AIMessages
	oauthState := newOAuthStateStore()
	youtubeOAuth := newYouTubeOAuthHandler(opts.Store, oauthState)
	supportOpen := newSupportOpenHandler()
	leaderboardPublisher := opts.LeaderboardPublisher
	if leaderboardPublisher == nil && opts.ViewerStore != nil {
		leaderboardPublisher = newLeaderboardPublisher(opts.Hub, opts.ViewerStore, opts.Store)
	}
	configHandler.leaderboardPublisher = leaderboardPublisher
	viewersHandler := newViewersHandler(opts.ViewerStore, opts.Store, leaderboardPublisher, opts.StreamRecap)
	commandsHandler := newCommandsHandler(opts.ViewerStore)
	commandsHandler.cfg = opts.Store
	commandsHandler.ai = opts.AIMessages
	viewersHandler.ai = opts.AIMessages
	overlayAssets.ai = opts.AIMessages
	greetingsHandler := newGreetingsHandler(opts.ViewerStore, opts.Store, opts.Hub)
	progressionHandler := newProgressionHandler(opts.ViewerStore, opts.Hub)
	progressionHandler.cfg = opts.Store
	awardsHandler := newAwardsHandler(opts.ViewerStore, opts.Hub, leaderboardPublisher, opts.Store, opts.LeaderboardVisibility)
	contractPresentation, err := newViewerContractPresentation(opts.ViewerStore)
	if err != nil {
		return nil, errors.Errorf("initialize viewer contract presentation: %w", err)
	}
	opts.Hub.SetViewerContractPresentation(contractPresentation)
	viewerContractsHandler := newViewerContractsHandler(
		opts.ViewerStore,
		opts.Hub,
		opts.Store,
		leaderboardPublisher,
		opts.LeaderboardVisibility,
		contractPresentation,
	)
	viewerContractsHandler.ai = opts.AIMessages
	awardsHandler.ai = opts.AIMessages
	rewardHistoryHandler := newRewardHistoryHandler(opts.ViewerStore)
	sessionsHandler := newSessionsHandler(opts.ViewerStore, opts.Store)
	streamRecapsHandler := newStreamRecapsHandler(opts.ViewerStore, opts.Store, opts.StreamRecap)
	opts.Hub.SetStreamRecapController(opts.StreamRecap)
	overlayDebug := newOverlayDebugHandler(opts.Hub)
	visibilityHandler := &leaderboardVisibilityHandler{controller: opts.LeaderboardVisibility, hub: opts.Hub}

	mux := http.NewServeMux()
	if opts.SimulatorBus != nil {
		mux.Handle("GET /simulator/", http.StripPrefix("/simulator/", http.FileServer(http.FS(static.simulator))))
		mux.HandleFunc("POST /api/simulator/reset", resetSimulator(opts, viewerContractsHandler))
		mux.HandleFunc("POST /api/simulator/unlock", progressionHandler.simulateUnlock)
		mux.Handle("POST /api/simulator/send", sendSimulatedMessage(opts.SimulatorBus))
	}
	mux.HandleFunc("POST /api/packs/import", packHandler(opts))
	mux.HandleFunc("POST /api/packs/export", packHandler(opts))
	registerAIRoutes(mux, opts.AIMessages)
	mux.HandleFunc("POST /api/ai-messages/force", messagesHandler.handleForce)
	instanceID := ""
	if rt != nil {
		instanceID = rt.InstanceID
	}
	mux.HandleFunc("GET /health", handleHealth(instanceID))
	mux.HandleFunc("GET /ws", opts.Hub.serveWS)
	mux.HandleFunc("GET /ws/overlay-debug", opts.Hub.serveDebugWS)
	mux.HandleFunc("POST /api/overlay-debug/scenario/fire", overlayDebug.handleFire)
	mux.HandleFunc("POST /api/overlay-debug/session/reset", overlayDebug.handleReset)
	mux.HandleFunc("GET /api/config", configHandler.handleGet)
	mux.HandleFunc("POST /api/config/update", configHandler.handleUpdate)
	mux.HandleFunc("POST /api/credentials/provider", configHandler.providerCredential)
	mux.HandleFunc("POST /api/credentials/connection", configHandler.connectionCredential)
	mux.HandleFunc("POST /api/overlay/activate", configHandler.handleOverlayActivate)
	mux.HandleFunc("POST /api/overlay/assets/upload", overlayAssets.handleUpload)
	mux.HandleFunc("POST /api/overlay/assets/delete", overlayAssets.handleDelete)
	mux.HandleFunc("GET /api/status", statusHandler.handleGet)
	mux.HandleFunc("GET /api/diagnostics", diagnosticsHandler.handleGet)
	mux.HandleFunc("POST /api/youtube/oauth/start", youtubeOAuth.handleStartAPI)
	mux.HandleFunc("POST /api/support/open", supportOpen.handleOpen)
	mux.HandleFunc("GET /oauth/youtube/start", youtubeOAuth.handleStart)
	mux.HandleFunc("GET /oauth/youtube/callback", youtubeOAuth.handleCallback)
	mux.HandleFunc("GET /api/messages/recent", messagesHandler.handleRecent)
	mux.HandleFunc("POST /api/messages/delete", messagesHandler.handleDelete)
	mux.HandleFunc("GET /api/viewers", viewersHandler.handleList)
	mux.HandleFunc("GET /api/viewers/get", viewersHandler.handleGet)
	mux.HandleFunc("POST /api/viewers/status", viewersHandler.handleVisualStatus)
	mux.HandleFunc("POST /api/viewers/merge", viewersHandler.handleMerge)
	mux.HandleFunc("GET /api/chat-visibility", viewersHandler.handleHiddenAccounts)
	mux.HandleFunc("POST /api/chat-visibility/update", viewersHandler.updateHiddenAccount)
	mux.HandleFunc("POST /api/viewers/update", viewersHandler.handleUpdate)
	mux.HandleFunc("POST /api/viewers/avatar/upload", viewersHandler.handleAvatarUpload)
	mux.HandleFunc("POST /api/viewers/avatar/clear", viewersHandler.handleAvatarClear)
	mux.HandleFunc("POST /api/sessions/start", viewersHandler.handleStartSession)
	mux.HandleFunc("GET /api/sessions", sessionsHandler.handleList)
	mux.HandleFunc("GET /api/sessions/get", sessionsHandler.handleGet)
	mux.HandleFunc("GET /api/sessions/title-suggestion", sessionsHandler.handleTitleSuggestion)
	mux.HandleFunc("GET /api/stream-recaps/current", streamRecapsHandler.handleCurrent)
	mux.HandleFunc("POST /api/stream-recaps/show", streamRecapsHandler.handleShow)
	mux.HandleFunc("POST /api/stream-recaps/show-all", streamRecapsHandler.handleShowAll)
	mux.HandleFunc("POST /api/stream-recaps/hide", streamRecapsHandler.handleHide)
	mux.HandleFunc("GET /api/leaderboard", viewersHandler.handleLeaderboard)
	mux.HandleFunc("GET /api/leaderboard/visibility", visibilityHandler.handleGet)
	mux.HandleFunc("POST /api/leaderboard/show", visibilityHandler.handleShow)
	mux.HandleFunc("POST /api/leaderboard/hide", visibilityHandler.handleHide)
	mux.HandleFunc("POST /api/leaderboard/pin", visibilityHandler.handlePin)
	mux.HandleFunc("POST /api/leaderboard/resume", visibilityHandler.handleResume)
	mux.HandleFunc("GET /api/commands", commandsHandler.handleList)
	mux.HandleFunc("GET /api/greetings", greetingsHandler.handleList)
	mux.HandleFunc("POST /api/greetings/update", greetingsHandler.handleUpdate)
	mux.HandleFunc("POST /api/greetings/preview", greetingsHandler.handlePreview)
	mux.HandleFunc("GET /api/progression/levels", progressionHandler.handleLevels)
	mux.HandleFunc("GET /api/progression/achievements", progressionHandler.handleAchievements)
	mux.HandleFunc("GET /api/progression/settings", progressionHandler.handleSettings)
	mux.HandleFunc("GET /api/progression/status", progressionHandler.handleStatus)
	mux.HandleFunc("GET /api/progression/viewer", progressionHandler.handleViewer)
	mux.HandleFunc("POST /api/progression/levels/create", progressionHandler.handleLevelCreate)
	mux.HandleFunc("POST /api/progression/levels/update", progressionHandler.handleLevelUpdate)
	mux.HandleFunc("POST /api/progression/levels/delete", progressionHandler.handleLevelDelete)
	mux.HandleFunc("POST /api/progression/achievements/create", progressionHandler.handleAchievementCreate)
	mux.HandleFunc("POST /api/progression/achievements/update", progressionHandler.handleAchievementUpdate)
	mux.HandleFunc("POST /api/progression/achievements/delete", progressionHandler.handleAchievementDelete)
	mux.HandleFunc("POST /api/progression/settings/update", progressionHandler.handleSettingsUpdate)
	mux.HandleFunc("POST /api/progression/reconcile", progressionHandler.handleReconcile)
	mux.HandleFunc("POST /api/progression/preview", progressionHandler.handlePreview)
	mux.HandleFunc("POST /api/commands/check-phrases", checkEffectPhrases)
	mux.HandleFunc("POST /api/commands/create", commandsHandler.handleCreate)
	mux.HandleFunc("POST /api/commands/update", commandsHandler.handleUpdate)
	mux.HandleFunc("POST /api/commands/delete", commandsHandler.handleDelete)
	mux.HandleFunc("GET /api/awards", awardsHandler.handleList)
	mux.HandleFunc("POST /api/awards/create", awardsHandler.handleCreate)
	mux.HandleFunc("POST /api/awards/update", awardsHandler.handleUpdate)
	mux.HandleFunc("POST /api/awards/delete", awardsHandler.handleDelete)
	mux.HandleFunc("POST /api/awards/grant", awardsHandler.handleGrant)
	mux.HandleFunc("GET /api/viewer-contracts/current", viewerContractsHandler.handleCurrent)
	mux.HandleFunc("POST /api/viewer-contracts/open", viewerContractsHandler.handleOpen)
	mux.HandleFunc("POST /api/viewer-contracts/announce", viewerContractsHandler.handleAnnounce)
	mux.HandleFunc("POST /api/viewer-contracts/award", viewerContractsHandler.handleAward)
	mux.HandleFunc("POST /api/viewer-contracts/close", viewerContractsHandler.handleClose)
	mux.HandleFunc("POST /api/viewer-contracts/display", viewerContractsHandler.handleDisplay)
	mux.HandleFunc("GET /api/reward-history", rewardHistoryHandler.handleList)
	mux.HandleFunc("GET /api/live-events", liveEventsHandler(opts.ViewerStore))
	mux.Handle("GET /dock/messages/", http.StripPrefix("/dock/messages/", http.FileServer(http.FS(static.dock))))
	mux.HandleFunc("GET /dock/messages", func(w http.ResponseWriter, r *http.Request) {
		serveFSFile(w, r, static.dock, "index.html")
	})
	mux.HandleFunc("GET /overlay/assets/{filename}", overlayAssets.handleGet)
	// Test pages deliberately reuse each production surface's assets while the
	// browser-side path check selects the isolated debug WebSocket audience.
	// Keep these routes before the production directory handlers so old builds
	// fail closed with 404 instead of ever falling through to a live overlay.
	mux.HandleFunc("GET /overlay/test/chat", func(w http.ResponseWriter, r *http.Request) {
		serveFSFile(w, r, static.overlay, "index.html")
	})
	mux.HandleFunc("GET /overlay/test/leaderboard", func(w http.ResponseWriter, r *http.Request) {
		serveFSFile(w, r, static.leaderboard, "index.html")
	})
	mux.HandleFunc("GET /overlay/test/alert", func(w http.ResponseWriter, r *http.Request) {
		serveFSFile(w, r, static.alert, "index.html")
	})
	mux.Handle("GET /overlay/leaderboard/", http.StripPrefix("/overlay/leaderboard/", http.FileServer(http.FS(static.leaderboard))))
	mux.HandleFunc("GET /overlay/leaderboard", func(w http.ResponseWriter, r *http.Request) {
		serveFSFile(w, r, static.leaderboard, "index.html")
	})
	mux.Handle("GET /overlay/alert/", http.StripPrefix("/overlay/alert/", http.FileServer(http.FS(static.alert))))
	mux.HandleFunc("GET /overlay/alert", func(w http.ResponseWriter, r *http.Request) {
		serveFSFile(w, r, static.alert, "index.html")
	})
	mux.Handle("GET /overlay/recap/", http.StripPrefix("/overlay/recap/", http.FileServer(http.FS(static.recap))))
	mux.HandleFunc("GET /overlay/recap", func(w http.ResponseWriter, r *http.Request) {
		serveFSFile(w, r, static.recap, "index.html")
	})
	mux.Handle("GET /overlay/", http.StripPrefix("/overlay/", http.FileServer(http.FS(static.overlay))))
	mux.HandleFunc("GET /overlay", func(w http.ResponseWriter, r *http.Request) {
		serveFSFile(w, r, static.overlay, "index.html")
	})
	mux.Handle("GET /shared/", http.StripPrefix("/shared/", http.FileServer(http.FS(static.shared))))
	mux.Handle("GET /", http.FileServer(http.FS(static.admin)))

	return coordinatePackWrites(mux), nil
}
