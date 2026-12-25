package contentpack

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"sort"
	"strings"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/packimport"
	"github.com/mechastrider/comm-relay/internal/packlock"
	"github.com/mechastrider/comm-relay/internal/store"
)

// Options selects repository operations and explicit conflict resolutions.
type Options struct {
	ReplaceExisting bool     `json:"replace_existing,omitempty"`
	DurationsOnly   bool     `json:"-"`
	LegacyAI        bool     `json:"-"`
	External        bool     `json:"external_dependencies,omitempty"`
	Snapshot        string   `json:"snapshot,omitempty"`
	KeepProfile     []string `json:"keep_profile,omitempty"`
	Expected        string   `json:"expected,omitempty"`
	Action          string   `json:"action"`
	Dir             string   `json:"directory"`
	Sections        []string `json:"sections,omitempty"`
	IDs             []string `json:"ids,omitempty"`
	Resolve         []string `json:"resolve,omitempty"`
	Host            bool     `json:"apply_host,omitempty"`
	DryRun          bool     `json:"dry_run,omitempty"`
}

// Profile connects the shared engine to an open desktop or offline profile.
type Profile struct {
	DB     *store.Store
	Config *config.Store
	Paths  packimport.ConfigPaths
	Fresh  bool
}

// OfflineConfig creates a profile-backed settings store without loading credentials.
func OfflineConfig(db *store.Store, path string) (*config.Store, error) {
	cfg, err := db.LoadProfile()
	if err != nil {
		return nil, err
	}
	if cfg == nil {
		cfg = config.Default()
	}
	return config.NewProfileStore(path, cfg, func(prev, next config.Config) error { return db.UpdateProfile(prev, next, nil) })
}

// Row describes one item in a preview or a completed operation.
type Row struct {
	ValidationErrors config.FieldErrors `json:"validation_errors,omitempty"`
	Selectable       bool               `json:"selectable,omitempty"`
	Section          string             `json:"section"`
	ID               string             `json:"id"`
	Action           string             `json:"action"`
	Reason           string             `json:"reason,omitempty"`
	Profile          any                `json:"profile,omitempty"`
	Pack             any                `json:"pack,omitempty"`
}

// Result contains all selected records, including independent skips.
type Result struct {
	Snapshot string `json:"snapshot,omitempty"`
	Token    string `json:"token,omitempty"`
	Slug     string `json:"slug"`
	Version  int    `json:"schema_version"`
	Rows     []Row  `json:"rows"`
}

type commonVersion struct {
	AcceptedImport string `json:"accepted_import,omitempty"`
	Profile        string `json:"profile"`
	Pack           string `json:"pack"`
}

func decide(src, dst, sourceBase, destBase string, explicit bool) (string, string) {
	switch {
	case src == dst || src != "" && src == sourceBase && dst == destBase:
		return "same", ""
	case src == "":
		return "keep", "source record is absent"
	case explicit && dst == "":
		return "create", "explicit restore"
	case explicit:
		return "update", "explicit selection"
	case dst == "" && destBase == "":
		return "create", ""
	case dst == "":
		return "conflict", "deleted at destination"
	case dst == destBase:
		return "update", ""
	case src == sourceBase:
		return "keep", "destination was edited"
	case destBase == "":
		return "conflict", "existing ID has different content"
	default:
		return "conflict", "both sides changed"
	}
}
func (o Options) selects(k key, record any) bool {
	if a, ok := record.(*config.DictionaryArticle); ok && (len(o.Sections) == 0 || slices.Contains(o.Sections, "dictionaries")) && (len(o.IDs) == 0 || slices.Contains(o.IDs, a.DictionaryID)) {
		return true
	}
	if len(o.Sections) > 0 && !slices.Contains(o.Sections, k.Section) {
		return false
	}
	if len(o.IDs) > 0 && !slices.Contains(o.IDs, k.ID) {
		return false
	}
	return o.Action != "import" || k.Section != "host" || o.Host || slices.Contains(o.Sections, "host")
}
func selection(src, dst records, o Options) map[key]bool {
	selected := map[key]bool{}
	var add func(key)
	add = func(k key) {
		if selected[k] {
			return
		}
		selected[k] = true
		if o.Action == "export" && o.External {
			return
		}
		for _, dep := range dependencies(src[k]) {
			if o.Action == "import" && dep.Section == "host" && !o.Host && !slices.Contains(o.Sections, "host") {
				continue
			}
			add(dep)
		}
	}
	for _, rows := range []records{src, dst} {
		for k := range rows {
			if !o.selects(k, rows[k]) {
				continue
			}
			add(k)
		}
	}
	return selected
}
func orderedKeys(wanted map[key]bool) []key {
	keys := make([]key, 0, len(wanted))
	for k := range wanted {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		a, b := keys[i], keys[j]
		if a.Section == b.Section {
			return a.ID < b.ID
		}
		return slices.Index(sections, a.Section) < slices.Index(sections, b.Section)
	})
	return keys
}

// Run previews or applies one pack, updating the common ancestor only after a successful transfer.
func Run(ctx context.Context, p *Profile, o Options) (Result, error) {
	var result Result
	if o.ReplaceExisting && (o.DurationsOnly || (o.Action != "import" && o.Action != "export")) {
		return result, errors.Errorf("replace_existing requires a full-record import or export")
	}
	for _, id := range o.KeepProfile {
		if o.Action != "import" || o.DurationsOnly || slices.Contains(o.Resolve, id) {
			return result, errors.Errorf("keep_profile requires an import and one choice per record")
		}
	}
	if o.Dir == "" {
		return result, errors.Errorf("pack directory is required")
	}
	for _, s := range o.Sections {
		if !slices.Contains(sections, s) {
			return result, errors.Errorf("unknown section %s", s)
		}
	}
	if len(o.IDs) > 0 && len(o.Sections) != 1 {
		return result, errors.Errorf("select one section with --id")
	}
	dir, err := filepath.Abs(o.Dir)
	if err != nil {
		return result, err
	}
	export := o.Action == "export"
	inspect := o.Action == "validate" || o.Action == "inspect"
	if !export && !inspect && o.Action != "import" {
		return result, errors.Errorf("unknown pack action")
	}
	if p != nil {
		if err = checkLocation(dir, p.Paths.ConfigDir); err != nil {
			return result, err
		}
	}
	lock, err := packlock.Acquire(dir)
	if err != nil {
		return result, err
	}
	defer func() { _ = lock.Close() }()
	scratch, err := os.MkdirTemp("", "comm-relay-pack-*")
	if err != nil {
		return result, err
	}
	defer func() { _ = os.RemoveAll(scratch) }()
	pack, err := loadBundle(dir, export, scratch)
	if err != nil {
		return result, err
	}
	if o.DurationsOnly || o.LegacyAI {
		if o.Action != "import" || pack.manifest.Version != 1 {
			return result, errors.Errorf("legacy flags require a v1 import")
		}
		if o.DurationsOnly {
			o.Sections = []string{"commands"}
		} else if o.LegacyAI {
			o.Host = true
		}
	}
	result = Result{Slug: pack.manifest.Pack.Slug, Version: pack.manifest.Version, Rows: []Row{}}
	if inspect {
		return inspectBundle(pack, scratch, o, result)
	}
	if p == nil {
		return result, errors.Errorf("profile required")
	}
	stateDir := filepath.Join(p.Paths.ConfigDir, "pack-sync")
	statePath := filepath.Join(stateDir, digest([]byte(result.Slug))+".json")
	baseline := map[string]commonVersion{}
	if data, e := os.ReadFile(statePath); e == nil {
		if e = json.Unmarshal(data, &baseline); e != nil || baseline == nil {
			return result, errors.Errorf("invalid profile pack baseline")
		}
	} else if !os.IsNotExist(e) {
		return result, e
	}
	local := newBundle()
	local.rows, err = readProfile(p.DB, p.Config.Snapshot())
	if err != nil {
		return result, err
	}
	// Preserve the representation of older achievements with no icon field.
	for k, v := range local.rows {
		a, ok := v.(*achievement)
		if !ok || a.IconAsset == nil || *a.IconAsset != "" {
			continue
		}
		previous, _ := pack.rows[k].(*achievement)
		if previous == nil || previous.IconAsset == nil {
			a.IconAsset = nil
		}
	}
	local.normalizeMedia(p.Paths.AssetsDir)
	source, dest := pack, local
	if export {
		source, dest = local, pack
	}
	wanted := selection(source.rows, dest.rows, o)
	for _, id := range o.IDs {
		if !wanted[key{o.Sections[0], id}] {
			return result, errors.Errorf("unknown selected ID %s", id)
		}
	}
	fingerprints := []string{pack.manifest.Pack.Slug}
	// Unselected records can own a trigger or threshold that affects this plan.
	for _, k := range orderedKeys(selection(local.rows, nil, Options{})) {
		fingerprints = append(fingerprints, k.String(), hashRecord(local.rows[k]))
	}
	for _, k := range orderedKeys(wanted) {
		fingerprints = append(fingerprints, k.String(), hashRecord(source.rows[k]), hashRecord(dest.rows[k]), string(bytesOf(baseline[k.String()])), source.issues[k], dest.issues[k])
	}
	selectionOptions := o
	selectionOptions.DryRun = false
	selectionOptions.Expected = ""
	selectionOptions.Snapshot = ""
	result.Snapshot = digest(bytesOf(fingerprints))
	if o.Snapshot != "" && o.Snapshot != result.Snapshot {
		return result, errors.Errorf("content changed since preview; preview again")
	}
	result.Token = digest(append(bytesOf(selectionOptions), result.Snapshot...))
	if o.Expected != "" && o.Expected != result.Token {
		return result, errors.Errorf("content changed since preview; preview again")
	}

	mediaDir := p.Paths.AssetsDir
	if export {
		mediaDir, err = safePath(dir, "media")
		if err != nil {
			return result, err
		}
		if !o.DryRun {
			if err = pack.ensureManifest(dir); err != nil {
				return result, err
			}
		}
	}
	if o.DryRun && !export {
		dbPath := filepath.Join(scratch, "preview.db")
		if err = store.SnapshotDatabase(p.Paths.DBPath, dbPath); err != nil {
			return result, err
		}
		db, e := store.Open(dbPath, store.OpenOptions{})
		if e != nil {
			return result, e
		}
		defer func() { _ = db.Close() }()
		cfg, e := OfflineConfig(db, p.Paths.ConfigPath)
		if e != nil {
			return result, e
		}
		copyProfile := *p
		copyProfile.DB = db
		copyProfile.Config = cfg
		p = &copyProfile
		mediaDir = filepath.Join(scratch, "media")
	}
	preserveDependencies := (!export && !p.Fresh) || (export && o.ReplaceExisting)
	blocked := map[key]bool{}
	dirty := false
	var imported []key
	staged := map[key]store.AchievementChange{}
	for _, k := range transferOrder(wanted, source.rows) {
		if err = ctx.Err(); err != nil {
			return result, err
		}
		src, dst := source.rows[k], dest.rows[k]
		srcHash, dstHash := hashRecord(src), hashRecord(dst)
		common := baseline[k.String()]
		sourceBase, destBase := common.Pack, common.Profile
		if export {
			sourceBase, destBase = destBase, sourceBase
		}
		takeSource := slices.Contains(o.Resolve, k.String())
		bootstrapImport := !export && (p.Fresh || k.Section == "host" && common.Pack == "" && (o.Host || slices.Contains(o.Sections, "host")))
		action, reason := decide(srcHash, dstHash, sourceBase, destBase, bootstrapImport)
		var validationErrors config.FieldErrors
		// Included dependencies use the existing definition unless explicitly replaced.
		selected := o.selects(k, src)
		if preserveDependencies && !selected && src != nil && dst != nil && action != "same" {
			action, reason = "keep", "using existing dependency by ID"
		}
		replace := o.ReplaceExisting && src != nil && selected
		selectable := !export && !o.DurationsOnly && !replace && src != nil && (action == "conflict" || action == "keep")
		// Remember only the reviewed pair. Export still uses its actual sync ancestor.
		pair := dstHash + "/" + srcHash
		acknowledged := !export && !o.DurationsOnly && !takeSource && !replace && common.AcceptedImport == pair
		switch {
		case takeSource:
			action, reason = decide(srcHash, dstHash, sourceBase, destBase, true)
		case acknowledged:
			action, reason, selectable = "same", "", false
		case src != nil && action != "same" && slices.Contains(o.KeepProfile, k.String()):
			action, reason = "accepted", ""
		case replace && (action == "conflict" || action == "keep"):
			action, reason = decide(srcHash, dstHash, sourceBase, destBase, true)
		}
		if o.DurationsOnly {
			if src == nil || dst == nil {
				action, reason = "keep", "existing command required"
			} else {
				partial := *dst.(*command)
				partial.DurationMs = src.(*command).DurationMs
				src = &partial
				action, reason = "update", "duration only"
				if partial.DurationMs == dst.(*command).DurationMs {
					action = "same"
				}
			}
		}
		if !validID.MatchString(k.ID) || !filepath.IsLocal(k.ID+".json") {
			action, reason = "invalid", "unsupported portable ID"
		}
		if msg := source.issues[k]; msg != "" {
			action, reason = "invalid", msg
		}
		if msg := dest.issues[k]; msg != "" {
			action, reason = "invalid", msg
		}
		if action == "create" || action == "update" {
			for _, dep := range dependencies(src) {
				if (!export || !o.External) && (blocked[dep] || dest.rows[dep] == nil) {
					action, reason = "conflict", "unresolved dependency "+dep.String()
					break
				}
			}
		}
		if action == "create" || action == "update" {
			var writeErr error
			switch {
			case export && !o.DryRun:
				writeErr = pack.writeRecord(dir, k, src, source, mediaDir)
			case export: // The export preview performs no writes.
			case o.DurationsOnly:
				writeErr = updateDuration(p.DB, k.ID, src.(*command).DurationMs)
			default:
				if writeErr = source.copyMedia(src, mediaDir); writeErr == nil {
					if a, ok := src.(*achievement); ok {
						var change store.AchievementChange
						change, writeErr = prepareAchievement(p.DB, p.Config.Snapshot().AIMessages, a, dst != nil)
						if writeErr == nil {
							staged[k] = change
						}
					} else {
						writeErr = persist(p.DB, p.Config, src, dst != nil)
					}
				}
			}
			if writeErr != nil {
				action, reason = "conflict", writeErr.Error()
				validationErrors = config.ValidationFields(writeErr)
				if len(validationErrors) > 0 {
					reason = "settings validation failed"
				}
			}
		}
		r := Row{Section: k.Section, ID: k.ID, Action: action, Reason: reason, ValidationErrors: validationErrors}
		if selectable && action != "invalid" {
			r.Selectable = true
			r.Profile, r.Pack = local.rows[k], pack.rows[k]
		}
		if replace && action == "update" {
			r.Profile, r.Pack = local.rows[k], pack.rows[k]
		}
		switch action {
		case "accepted":
			common.AcceptedImport = pair
			baseline[k.String()] = common
			dirty = true
		case "conflict", "invalid":
			blocked[k] = true
			r.Profile, r.Pack = local.rows[k], pack.rows[k]
		case "create", "update", "same":
			if src != nil && !o.DurationsOnly && !acknowledged {
				next := commonVersion{Profile: srcHash, Pack: srcHash}
				if action == "same" {
					next = commonVersion{Profile: hashRecord(local.rows[k]), Pack: hashRecord(pack.rows[k])}
				} else {
					dest.rows[k] = src
				}
				if _, pending := staged[k]; pending {
					result.Rows = append(result.Rows, r)
					continue
				}
				if action != "same" && !export {
					imported = append(imported, k)
				}
				if baseline[k.String()] != next {
					baseline[k.String()] = next
					dirty = true
				}
			}
		}
		result.Rows = append(result.Rows, r)
	}
	if len(staged) > 0 {
		for _, k := range commitAchievementGroups(p.DB, pack.rows, local.rows, staged, result.Rows) {
			h := hashRecord(pack.rows[k])
			baseline[k.String()] = commonVersion{Pack: h, Profile: h}
			imported = append(imported, k)
			dirty = true
		}
	}
	if len(imported) > 0 && !o.DryRun {
		stored, e := readProfile(p.DB, p.Config.Snapshot())
		if e != nil {
			return result, e
		}
		for _, k := range imported {
			common := baseline[k.String()]
			if a, ok := stored[k].(*achievement); ok && a.IconAsset != nil && *a.IconAsset == "" && pack.rows[k].(*achievement).IconAsset == nil {
				a.IconAsset = nil
			}
			common.Profile = hashRecord(stored[k])
			baseline[k.String()] = common
		}
	}
	if o.LegacyAI && !o.DurationsOnly && pack.legacyAI != nil {
		r := Row{Section: "legacy", ID: "ai-settings", Action: "update"}
		if result.HasSkips() {
			r.Action = "keep"
			r.Reason = "resolve catalog conflicts before replacing shared settings"
		} else {
			err = p.Config.Mutate(func(c *config.Config) error {
				a := pack.legacyAI
				c.AIMessages.LLM, c.AIMessages.TTS = a.LLM, a.TTS
				c.AIMessages.Limits, c.AIMessages.Denylist = a.Limits, a.Denylist
				return nil
			})
			if err != nil {
				return result, err
			}
		}
		result.Rows = append(result.Rows, r)
	}
	if dirty && !o.DryRun {
		if err = atomicWrite(statePath, bytesOf(baseline)); err != nil {
			return result, err
		}
	}
	return result, nil
}

// HasSkips reports records requiring operator attention.
func (r Result) HasSkips() bool {
	return slices.ContainsFunc(r.Rows, func(x Row) bool { return x.Action == "conflict" || x.Action == "invalid" })
}

// Sections parses a comma-separated selection from the CLI.
func Sections(s string) []string { return strings.FieldsFunc(s, func(r rune) bool { return r == ',' }) }

func checkLocation(dir, profile string) error {
	a, e := packlock.CanonicalDirectory(dir)
	if e != nil {
		return e
	}
	b, e := packlock.CanonicalDirectory(profile)
	if e != nil {
		return e
	}
	for _, pair := range [][2]string{{a, b}, {b, a}} {
		rel, e := filepath.Rel(pair[0], pair[1])
		if e == nil && (rel == "." || filepath.IsLocal(rel)) {
			return errors.Errorf("pack and profile directories must be separate")
		}
	}
	return nil
}

func inspectBundle(pack *bundle, scratch string, o Options, result Result) (Result, error) {
	var validationErrors map[key]config.FieldErrors
	if o.Action == "validate" && pack.manifest.Version == 2 {
		var err error
		if validationErrors, err = validateRecords(pack, scratch); err != nil {
			return result, err
		}
	}
	for _, k := range orderedKeys(selection(pack.rows, nil, o)) {
		r := Row{Section: k.Section, ID: k.ID, Action: "present"}
		if pack.rows[k] == nil {
			r.Action = "external"
		}
		if msg := pack.issues[k]; msg != "" {
			r.Action = "invalid"
			r.Reason = msg
			r.ValidationErrors = validationErrors[k]
		}
		result.Rows = append(result.Rows, r)
	}
	return result, nil
}

func updateDuration(db *store.Store, id string, duration int) error {
	c, err := db.GetCommand(id)
	if err != nil {
		return err
	}
	c.DurationMs = duration
	_, err = db.UpdateCommand(store.UpdateCommandInput(*c))
	return err
}
