//go:build wails

package main

import (
	"bytes"
	"context"
	"embed"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	goruntime "runtime"
	"sync"
	"sync/atomic"
	"time"

	"github.com/mechastrider/comm-relay/internal/packcli"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"
	"github.com/pior/runnable"
	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/linux"
	"github.com/wailsapp/wails/v2/pkg/options/mac"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
	"github.com/wailsapp/wails/v2/pkg/runtime"

	"github.com/mechastrider/comm-relay/internal/bootstrap"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/desktopbridge"
	"github.com/mechastrider/comm-relay/internal/desktopentry"
	"github.com/mechastrider/comm-relay/internal/logging"
	webassets "github.com/mechastrider/comm-relay/web"
)

// DesktopAPI exposes native integrations to the admin WebView (Wails bindings).
type DesktopAPI struct {
	app *desktopApp
}

// SavePNGFile opens a native save dialog and writes a PNG payload.
// Returns an empty path when the user cancels.
func (api *DesktopAPI) SavePNGFile(dialogTitle, defaultFilename, pngBase64 string) (string, error) {
	if api == nil || api.app == nil || api.app.wailsCtx == nil {
		return "", errors.New("desktop api not ready")
	}
	return desktopbridge.WritePNGWithSaveDialog(api.app.wailsCtx, dialogTitle, defaultFilename, pngBase64)
}

// ChoosePackDirectory opens a directory picker in the trusted desktop shell.
func (api *DesktopAPI) ChoosePackDirectory(directory string) (string, error) {
	if api == nil || api.app == nil || api.app.wailsCtx == nil {
		return "", errors.New("desktop api not ready")
	}
	options := runtime.OpenDialogOptions{CanCreateDirectories: true}
	if filepath.IsAbs(directory) {
		if info, err := os.Stat(directory); err == nil && info.IsDir() {
			options.DefaultDirectory = directory
		}
	}
	return runtime.OpenDirectoryDialog(api.app.wailsCtx, options)
}

//go:embed frontend
var frontendAssets embed.FS

//go:embed build/appicon.png
var appIcon []byte

type desktopApp struct {
	relay      *bootstrap.App
	adminURL   string
	debug      bool
	wailsCtx   context.Context
	logSession *logging.Session

	windowStore atomic.Pointer[config.Store]
	draft       atomic.Bool
	navMu       sync.Mutex
	viewReady   bool
	navigated   bool
}

func (a *desktopApp) tryNavigateAdmin() {
	a.navMu.Lock()

	if a.navigated || a.adminURL == "" || !a.viewReady {
		a.navMu.Unlock()
		return
	}

	a.navigated = true
	ctx, settings, url := a.wailsCtx, a.relay.Config, a.adminURL
	a.navMu.Unlock()
	saved := settings.Snapshot().DesktopWindow
	if err := restoreWindow(saved); err != nil {
		clog.Warn(ctx, "restore desktop window", slog.Any("error", err))
	}
	a.windowStore.Store(settings)
	js := fmt.Sprintf(`window.openAdmin(%q);`, url)
	runtime.WindowExecJS(ctx, js)
}

func (a *desktopApp) startup(ctx context.Context) {
	a.wailsCtx = ctx
	logging.SetupStderr(a.debug)
	if !simulateChatFlag {
		a.ensureLinuxDesktopEntry(ctx)
	}

	configPath := a.configPath()
	opts := bootstrap.Options{
		ConfigPath: configPath, Desktop: true,
		WebRoot: a.webRoot(),
		Debug:   a.debug,
	}
	if simulateChatFlag {
		opts = opts.WithChatSimulator()
	}
	app, err := bootstrap.New(opts)
	if err != nil {
		clog.Errorf(ctx, "initialize relay: %w", err)
		runtime.MessageDialog(ctx, runtime.MessageDialogOptions{
			Type:    runtime.ErrorDialog,
			Title:   "CommRelay",
			Message: fmt.Sprintf("Failed to start: %v", err),
		})
		runtime.Quit(ctx)
		return
	}

	snapshot := app.Config.Snapshot()
	cfg := &snapshot
	logSession, logErr := logging.Setup(cfg.Logging, opts.ConfigPath, a.debug)
	if logErr != nil {
		clog.Warn(ctx, "session log file unavailable", slog.Any("error", logErr))
	}
	a.logSession = logSession
	logging.LogSessionStarted(ctx, logSession)
	runnable.SetLogger(slog.Default())

	if err := app.Start(ctx); err != nil {
		clog.Errorf(ctx, "start relay: %w", err)
		runtime.MessageDialog(ctx, runtime.MessageDialogOptions{
			Type:    runtime.ErrorDialog,
			Title:   "CommRelay",
			Message: fmt.Sprintf("HTTP server did not start: %v", err),
		})
		runtime.Quit(ctx)
		return
	}

	a.navMu.Lock()
	a.relay = app
	a.adminURL = app.AdminURL()
	a.navMu.Unlock()
	if simulateChatFlag {
		runtime.BrowserOpenURL(ctx, app.AdminURL()+"simulator/")
	}
	app.LogStartup(ctx, opts.ConfigPath, a.webRoot(), logSession.FilePath())
	clog.Info(ctx, "comm-relay desktop ready", slog.String("admin_url", a.adminURL))
	a.tryNavigateAdmin()
}

const customTitlebar = goruntime.GOOS == "windows"

func (a *desktopApp) domReady(ctx context.Context) {
	if customTitlebar {
		runtime.WindowExecJS(ctx, fmt.Sprintf("window.showTitlebar(%q)", desktopWindowTitle()))
	}
	a.navMu.Lock()
	a.viewReady = true
	a.navMu.Unlock()

	a.tryNavigateAdmin()
}

func (a *desktopApp) beforeClose(ctx context.Context) bool {
	if a.preventDraftLoss(ctx, runtime.WindowExecJS) {
		return true
	}
	settings := a.windowStore.Load()
	if settings == nil {
		return false
	}
	frame, err := captureWindow()
	if err == nil && frame.Valid() {
		err = settings.Mutate(func(cfg *config.Config) error {
			cfg.DesktopWindow = frame
			return nil
		})
	}
	if err != nil {
		clog.Warn(ctx, "save desktop window", slog.Any("error", err))
	}
	return false
}

func (a *desktopApp) shutdown(ctx context.Context) {
	if a.relay != nil {
		stopCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()

		if err := a.relay.Stop(stopCtx); err != nil {
			clog.Errorf(ctx, "stop relay: %w", err)
		}
	}

	if a.logSession != nil {
		if err := a.logSession.Close(); err != nil {
			clog.Warn(ctx, "close session log", slog.Any("error", err))
		}
	}
}

func (a *desktopApp) configPath() string {
	if configPathFlag != "" {
		return configPathFlag
	}
	path, err := config.DefaultUserConfigPath()
	if err != nil {
		clog.Errorf(context.Background(), "resolve config path: %w", err)
		return "config.json"
	}
	return path
}

func (a *desktopApp) webRoot() string {
	return webRootFlag
}

// ensureLinuxDesktopEntry installs an XDG .desktop file and icon so Linux Mint /
// Cinnamon (and similar DEs) can show CommRelay in the panel and application menu.
// Linux does not embed application icons in binaries.
func (a *desktopApp) ensureLinuxDesktopEntry(ctx context.Context) {
	if goruntime.GOOS != "linux" || len(appIcon) == 0 {
		return
	}

	exe, err := os.Executable()
	if err != nil {
		clog.Warn(ctx, "resolve executable for desktop entry", slog.Any("error", err))
		return
	}
	if resolved, err := filepath.EvalSymlinks(exe); err == nil {
		exe = resolved
	}

	if err := desktopentry.Install(desktopentry.Options{
		ExecPath:       exe,
		IconPNG:        appIcon,
		StartupWMClass: "CommRelay",
	}); err != nil {
		clog.Warn(ctx, "install linux desktop entry", slog.Any("error", err))
	}
}

var (
	configPathFlag   string
	webRootFlag      string
	debugFlag        bool
	simulateChatFlag bool
)

func desktopWindowTitle() string {
	if simulateChatFlag {
		return "CommRelay · Simulator"
	}
	return "CommRelay"
}

func desktopWindowClass() string {
	if simulateChatFlag {
		return "CommRelaySimulatorWindow"
	}
	return "CommRelayMainWindow"
}

func main() {
	packcli.Dispatch()
	flag.StringVar(&configPathFlag, "config", "", "path to config.json (default: OS user config dir)")
	flag.StringVar(&webRootFlag, "web", "", "path to web static assets on disk (default: embedded)")
	flag.BoolVar(&debugFlag, "debug", false, "enable debug logging")
	dataDir := flag.String("data-dir", "", "profile directory")
	flag.BoolVar(&simulateChatFlag, "simulate", false, "open test chat on the normal port with isolated activity")
	flag.Parse()
	if *dataDir != "" {
		if configPathFlag != "" {
			fmt.Fprintln(os.Stderr, "choose either -config or -data-dir")
			os.Exit(2)
		}
		configPathFlag = filepath.Join(*dataDir, "config.json")
	}

	app := &desktopApp{debug: debugFlag}
	desktopAPI := &DesktopAPI{app: app}

	instanceID := "mechastrider.comm-relay.desktop"
	if simulateChatFlag {
		instanceID += ".simulator"
	}
	err := wails.Run(&options.App{
		Title:             desktopWindowTitle(),
		Frameless:         customTitlebar,
		Width:             1100,
		Height:            760,
		MinWidth:          800,
		MinHeight:         600,
		StartHidden:       false,
		HideWindowOnClose: false,
		BackgroundColour:  &options.RGBA{R: 17, G: 17, B: 17, A: 255},
		AssetServer: &assetserver.Options{
			Assets: frontendAssets,
			Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Path == "/appicon.png" {
					w.Header().Set("Content-Type", "image/png")
					http.ServeContent(w, r, "appicon.png", time.Time{}, bytes.NewReader(appIcon))
					return
				}
				if r.URL.Path != "/shared/message-audio.js" {
					http.NotFound(w, r)
					return
				}
				http.ServeFileFS(w, r, webassets.FS, "shared/message-audio.js")
			}),
		},
		OnStartup:     app.startup,
		OnDomReady:    app.domReady,
		OnShutdown:    app.shutdown,
		OnBeforeClose: app.beforeClose,
		Windows:       &windows.Options{WindowClassName: desktopWindowClass()},
		Bind: []interface{}{
			desktopAPI,
		},
		BindingsAllowedOrigins: "http://127.0.0.1:*,http://localhost:*",
		Linux: &linux.Options{
			Icon:             appIcon,
			ProgramName:      "CommRelay",
			WebviewGpuPolicy: linux.WebviewGpuPolicyNever,
		},
		Mac: &mac.Options{
			Preferences: &mac.Preferences{EnableAutoplayWithoutUserAction: mac.Enabled},
			About: &mac.AboutInfo{
				Title:   "CommRelay",
				Message: "Local multi-platform chat overlay for OBS",
				Icon:    appIcon,
			},
		},
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId: instanceID,
			OnSecondInstanceLaunch: func(options.SecondInstanceData) {
				if app.wailsCtx == nil {
					return
				}
				runtime.WindowUnminimise(app.wailsCtx)
				runtime.Show(app.wailsCtx)
			},
		},
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "comm-relay-desktop: %v\n", err)
		os.Exit(1)
	}
}
