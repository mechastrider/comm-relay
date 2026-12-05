package main

import (
	"flag"
	"fmt"
	"os"
	"path/filepath"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/packimport"
	"github.com/mechastrider/comm-relay/internal/store"
)

func main() {
	if len(os.Args) < 2 {
		printUsage()
		os.Exit(2)
	}

	action := os.Args[1]
	if action != "validate" && action != "apply" && action != "export-characters" {
		printUsage()
		os.Exit(2)
	}
	if err := run(action, os.Args[2:]); err != nil {
		fmt.Fprintf(os.Stderr, "pack-import %s: %v\n", action, err)
		os.Exit(1)
	}
}

func printUsage() {
	fmt.Fprint(os.Stderr, `Usage:
  pack-import validate --pack <pack-dir>
  pack-import export-characters --pack <pack-dir> [--config-dir <dir>]
  pack-import apply --pack <pack-dir> [--config-dir <dir>] [--dry-run] [--durations-only] [--replace-ai-settings]

Environment:
  COMM_RELAY_CONFIG_DIR  CommRelay config directory when --config-dir is omitted
`)
}

func run(action string, args []string) error {
	flags := flag.NewFlagSet(action, flag.ExitOnError)
	packDir := flags.String("pack", "", "pack directory containing pack.yaml")
	var configDir string
	var opts packimport.ApplyOptions
	if action != "validate" {
		flags.StringVar(&configDir, "config-dir", "", "CommRelay profile directory")
	}
	if action == "apply" {
		flags.StringVar(&configDir, "data-dir", "", "CommRelay profile directory")
		flags.BoolVar(&opts.DryRun, "dry-run", false, "show planned changes without writing to the destination")
		flags.BoolVar(&opts.DurationsOnly, "durations-only", false, "update only duration_ms for existing commands")
		flags.BoolVar(&opts.ReplaceAISettings, "replace-ai-settings", false, "replace shared AI settings in an initialized profile")
	}
	if err := flags.Parse(args); err != nil {
		return err
	}
	if *packDir == "" || flags.NArg() != 0 {
		return errors.Errorf("use --pack <pack-dir>")
	}
	pack, err := packimport.LoadPackDir(*packDir)
	if err != nil {
		return err
	}
	if action == "validate" {
		if err := packimport.ValidatePack(pack); err != nil {
			return err
		}
		fmt.Printf("OK %s (%d commands, %d greetings)\n", pack.Pack.Slug, len(pack.Commands), len(pack.Greetings))
		return nil
	}

	paths := packimport.ResolveConfigPaths(configDir)
	if paths.ConfigDir == "" {
		return errors.Errorf("profile directory not set; use --config-dir or COMM_RELAY_CONFIG_DIR")
	}
	if action == "export-characters" {
		count, err := packimport.ExportCharacters(pack, paths)
		if err != nil {
			return err
		}
		fmt.Printf("exported %d character(s) to %s\n", count, pack.Dir())
		return nil
	}
	if err := packimport.ValidatePack(pack); err != nil {
		return err
	}
	if pack.HasCharacters() && !opts.DurationsOnly {
		if err := checkLegacyProfile(paths); err != nil {
			return err
		}
	}
	return apply(pack, paths, opts)
}

func checkLegacyProfile(paths packimport.ConfigPaths) error {
	if _, err := os.Stat(paths.ConfigPath); os.IsNotExist(err) {
		return nil
	} else if err != nil {
		return err
	}
	ready, err := store.HasProfileSettings(paths.DBPath)
	if err != nil {
		return err
	}
	if !ready {
		return errors.Errorf("open this legacy profile in CommRelay once to migrate its settings before importing characters")
	}
	return nil
}

func apply(pack *packimport.Pack, paths packimport.ConfigPaths, opts packimport.ApplyOptions) error {
	dbPath := paths.DBPath
	if opts.DryRun {
		scratch, err := os.MkdirTemp("", "comm-relay-pack-plan-*")
		if err != nil {
			return err
		}
		defer func() { _ = os.RemoveAll(scratch) }()
		dbPath = filepath.Join(scratch, "comm-relay.db")
		if _, statErr := os.Stat(paths.DBPath); statErr == nil {
			if err := store.SnapshotDatabase(paths.DBPath, dbPath); err != nil {
				return errors.Errorf("snapshot destination: %w", err)
			}
		} else if !os.IsNotExist(statErr) {
			return statErr
		}
	} else if err := os.MkdirAll(paths.AssetsDir, 0o755); err != nil {
		return errors.Errorf("create assets directory: %w", err)
	}

	db, err := store.Open(dbPath, store.OpenOptions{TimeLocale: pack.Pack.Locale, BackupProfile: !opts.DryRun})
	if err != nil {
		return errors.Errorf("open store: %w", err)
	}
	defer func() { _ = db.Close() }()
	result, err := packimport.Apply(pack, db, paths.AssetsDir, opts)
	if err != nil {
		return err
	}

	for _, action := range result.Planned {
		fmt.Printf("%-8s !%-12s %s\n", action.Kind, action.Trigger, action.Detail)
	}
	for _, action := range result.PlannedGreetings {
		fmt.Printf("%-8s @%-14s %s\n", action.Kind, action.ID, action.Detail)
	}
	for _, action := range result.PlannedCharacters {
		fmt.Printf("%-8s character %s\n", action.Kind, action.ID)
	}
	if pack.HasCharacters() && !opts.DurationsOnly {
		if result.ApplyAISettings {
			fmt.Println("shared AI settings: import")
		} else {
			fmt.Println("shared AI settings: keep destination values")
		}
	}
	if !opts.DryRun {
		fmt.Printf("applied pack to %s (commands: %d, greetings: %d)\n", paths.DBPath, result.Applied, result.AppliedGreetings)
		fmt.Printf("assets dir: %s\n", paths.AssetsDir)
	}
	return nil
}
