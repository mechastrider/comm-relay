package main

import (
	"flag"
	"fmt"
	"os"
	"path/filepath"

	"github.com/mechastrider/comm-relay/internal/packcli"

	"github.com/mechastrider/comm-relay/internal/bootstrap"
)

func main() {
	packcli.Dispatch()
	configPath := flag.String("config", "", "path to config.json")
	addr := flag.String("addr", "", "HTTP listen address (overrides config server_port)")
	webRoot := flag.String("web", "", "path to web static assets on disk (default: embedded in binary)")
	debug := flag.Bool("debug", false, "enable debug logging")
	dataDir := flag.String("data-dir", "", "profile directory")
	secretsDir := flag.String("secrets-dir", "", "service credential directory outside the profile")
	var bindings []string
	flag.Func("secret-env", "static credential slot=ENV_VAR (repeatable)", func(value string) error { bindings = append(bindings, value); return nil })
	simulate := flag.Bool("simulate", false, "start test chat on the normal port with isolated activity")
	flag.Parse()
	if *dataDir != "" && *configPath != "" {
		fmt.Fprintln(os.Stderr, "choose either -config or -data-dir")
		os.Exit(2)
	}
	if *configPath == "" {
		*configPath = filepath.Join(*dataDir, "config.json")
	}

	opts := bootstrap.Options{
		ConfigPath: *configPath, SecretsDir: *secretsDir, SecretEnv: bindings,
		Addr:    *addr,
		WebRoot: *webRoot,
		Debug:   *debug,
	}
	if *simulate {
		if opts.SecretsDir != "" || len(bindings) > 0 || opts.Addr != "" {
			fmt.Fprintln(os.Stderr, "-simulate uses the profile port and isolated credentials; omit -addr, -secrets-dir and -secret-env")
			os.Exit(2)
		}
		opts = opts.WithChatSimulator()
	}
	if err := bootstrap.Run(opts); err != nil {
		fmt.Fprintf(os.Stderr, "comm-relay: %v\n", err)
		os.Exit(1)
	}
}
