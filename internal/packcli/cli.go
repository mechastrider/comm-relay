// Package packcli dispatches content-pack commands before the GUI or server starts.
package packcli

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"maps"
	"os"
	"path/filepath"
	"slices"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/contentpack"
	"github.com/mechastrider/comm-relay/internal/packimport"
	"github.com/mechastrider/comm-relay/internal/packlock"
	"github.com/mechastrider/comm-relay/internal/store"
)

const usage = `Usage: pack {inspect|validate|import|export} DIRECTORY [options]
  --data-dir DIR        CommRelay profile directory
  --section NAME       repeatable, or comma-separated
  --id ID              restrict a single section (repeatable)
  --apply-host         switch the active host and reactions
  --replace-existing   replace selected destination records on import or export
  --resolve SECTION/ID explicitly take the source version for this record
  --keep-profile SECTION/ID accept the local version for this import conflict
  --external-dependencies export references without bundling their targets
  --dry-run            show the plan without changing the profile or pack
  --json               print a machine-readable report
Exit codes: 0 success, 1 failure, 2 usage, 3 skipped conflicts or invalid records.
`

// Dispatch executes an explicitly requested subcommand and otherwise returns to normal startup.
func Dispatch() {
	if len(os.Args) > 1 && os.Args[1] == "pack" {
		attachConsole()
		os.Exit(Run(os.Args[2:], os.Stdout, os.Stderr))
	}
}

// Run executes the CLI and returns the shell exit code.
func Run(args []string, out, diagnostics io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		if _, err := fmt.Fprint(out, usage); err != nil {
			return 1
		}
		return 0
	}
	o := contentpack.Options{Action: args[0]}
	args = args[1:]
	if o.Action == "apply" {
		o.Action = "import"
	}
	flags := flag.NewFlagSet("pack "+o.Action, flag.ContinueOnError)
	flags.SetOutput(diagnostics)
	var dir string
	var asJSON bool
	flags.StringVar(&dir, "data-dir", "", "profile directory")
	flags.StringVar(&dir, "config-dir", "", "profile directory")
	flags.StringVar(&o.Dir, "pack", "", "pack directory")
	flags.BoolVar(&o.DurationsOnly, "durations-only", false, "only change durations of existing commands")
	flags.BoolVar(&o.LegacyAI, "replace-ai-settings", false, "explicitly import shared settings from v1")
	flags.BoolVar(&o.External, "external-dependencies", false, "export references only")
	flags.BoolVar(&o.DryRun, "dry-run", false, "preview")
	flags.BoolVar(&o.Host, "apply-host", false, "apply host")
	flags.BoolVar(&o.ReplaceExisting, "replace-existing", false, "replace selected destination records on import or export")
	flags.BoolVar(&asJSON, "json", false, "JSON report")
	for name, target := range map[string]*[]string{"section": &o.Sections, "id": &o.IDs, "resolve": &o.Resolve, "keep-profile": &o.KeepProfile} {
		flags.Func(name, name, func(s string) error { *target = append(*target, contentpack.Sections(s)...); return nil })
	}
	if len(args) > 0 && len(args[0]) > 0 && args[0][0] != '-' {
		o.Dir = args[0]
		args = args[1:]
	}
	if err := flags.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		return 2
	}
	if flags.NArg() != 0 || o.Dir == "" {
		_, _ = fmt.Fprint(diagnostics, usage)
		return 2
	}
	if o.ReplaceExisting && (o.DurationsOnly || (o.Action != "import" && o.Action != "export")) {
		_, _ = fmt.Fprintln(diagnostics, "--replace-existing requires a full-record import or export")
		return 2
	}
	if o.Action == "export-characters" {
		if err := exportCharacters(o.Dir, dir, out); err != nil {
			_, _ = fmt.Fprintln(diagnostics, err)
			return 1
		}
		return 0
	}
	r, err := run(dir, o)
	if err != nil {
		_, _ = fmt.Fprintln(diagnostics, err)
		return 1
	}
	if asJSON {
		if e := json.NewEncoder(out).Encode(r); e != nil {
			return 1
		}
	} else {
		if _, err := fmt.Fprintf(out, "%s (v%d)\n", r.Slug, r.Version); err != nil {
			return 1
		}
		for _, x := range r.Rows {
			if _, err := fmt.Fprintf(out, "%-9s %s/%s %s\n", x.Action, x.Section, x.ID, x.Reason); err != nil {
				return 1
			}
			for _, field := range slices.Sorted(maps.Keys(x.ValidationErrors)) {
				if _, err := fmt.Fprintf(out, "  %s: %s\n", field, x.ValidationErrors[field]); err != nil {
					return 1
				}
			}
			if x.Action == "conflict" {
				if _, err := fmt.Fprintf(out, "  profile: %s\n  pack: %s\n", compact(x.Profile), compact(x.Pack)); err != nil {
					return 1
				}
			}
		}
	}
	if r.HasSkips() {
		return 3
	}
	return 0
}
func compact(v any) string { b, _ := json.Marshal(v); return string(b) }
func run(dir string, o contentpack.Options) (contentpack.Result, error) {
	ctx := context.Background()
	var zero contentpack.Result
	switch o.Action {
	case "validate", "inspect":
		return contentpack.Run(ctx, nil, o)
	case "export", "import":
	default:
		return zero, errors.Errorf("unknown pack action %s", o.Action)
	}
	paths := packimport.ResolveConfigPaths(dir)
	if paths.ConfigDir == "" {
		return zero, errors.Errorf("profile directory is required")
	}
	if o.Action == "export" {
		if _, e := os.Stat(paths.DBPath); e != nil {
			return zero, e
		}
	}
	lock, err := packlock.Profile(paths.ConfigDir, o.DryRun)
	if err != nil {
		return zero, err
	}
	if lock != nil {
		defer func() { _ = lock.Close() }()
	}
	_, err = os.Stat(paths.DBPath)
	fresh := os.IsNotExist(err)
	if err != nil && !fresh {
		return zero, err
	}
	if fresh && o.Action == "export" {
		return zero, errors.Errorf("source profile does not exist")
	}
	if _, e := os.Stat(paths.ConfigPath); e == nil {
		ready, e := store.HasProfileSettings(paths.DBPath)
		if e != nil {
			return zero, e
		}
		if !ready {
			return zero, errors.Errorf("open this legacy profile in CommRelay once before transferring packs")
		}
	}
	dbPath := paths.DBPath
	if o.DryRun {
		scratch, e := os.MkdirTemp("", "pack-cli-*")
		if e != nil {
			return zero, e
		}
		defer func() { _ = os.RemoveAll(scratch) }()
		dbPath = filepath.Join(scratch, "profile.db")
		if !fresh {
			if e = store.SnapshotDatabase(paths.DBPath, dbPath); e != nil {
				return zero, e
			}
		}
	} else if err = os.MkdirAll(paths.ConfigDir, 0700); err != nil {
		return zero, err
	}
	db, err := store.Open(dbPath, store.OpenOptions{BackupProfile: !o.DryRun})
	if err != nil {
		return zero, err
	}
	defer func() { _ = db.Close() }()
	cfg, err := contentpack.OfflineConfig(db, paths.ConfigPath)
	if err != nil {
		return zero, err
	}
	paths.DBPath = dbPath
	return contentpack.Run(ctx, &contentpack.Profile{DB: db, Config: cfg, Paths: paths, Fresh: fresh}, o)
}
