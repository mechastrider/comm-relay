package main

import (
	"flag"
	"fmt"
	"os"
	"path/filepath"

	"github.com/mechastrider/comm-relay/internal/devseed"
)

func main() {
	configPath := flag.String("config", "", "path to config.json")
	reset := flag.Bool("reset", false, "remove existing comm-relay.db before seeding")
	dataDir := flag.String("data-dir", "", "profile directory")
	flag.Parse()
	if *dataDir != "" && *configPath != "" {
		fmt.Fprintln(os.Stderr, "choose either -config or -data-dir")
		os.Exit(2)
	}
	if *configPath == "" {
		if *dataDir == "" {
			*dataDir = "var/data"
		}
		*configPath = filepath.Join(*dataDir, "config.json")
	}

	result, err := devseed.Run(devseed.Options{
		ConfigPath: *configPath,
		Reset:      *reset,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "comm-relay-seed: %v\n", err)
		os.Exit(1)
	}

	fmt.Printf("Seeded %s\n", result.DBPath)
	fmt.Printf("  viewers:  %d\n", result.Viewers)
	fmt.Printf("  awards:   %d\n", result.Awards)
	fmt.Printf("  messages: %d\n", result.Messages)
	fmt.Printf("Run server: go run ./cmd/comm-relay-server -config %s -web ./web\n", result.ConfigPath)
}
