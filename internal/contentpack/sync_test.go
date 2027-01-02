package contentpack

import (
	"context"
	"encoding/binary"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/packimport"
	"github.com/mechastrider/comm-relay/internal/packlock"
	"github.com/mechastrider/comm-relay/internal/store"
)

func testProfile(t *testing.T) *Profile {
	t.Helper()
	paths := packimport.ResolveConfigPaths(t.TempDir())
	db, err := store.Open(paths.DBPath, store.OpenOptions{})
	require.NoError(t, err)
	t.Cleanup(func() { require.NoError(t, db.Close()) })
	cfg, err := OfflineConfig(db, paths.ConfigPath)
	require.NoError(t, err)
	return &Profile{DB: db, Config: cfg, Paths: paths}
}
func transfer(t *testing.T, p *Profile, o Options) Result {
	t.Helper()
	r, err := Run(context.Background(), p, o)
	require.NoError(t, err)
	return r
}
func actions(r Result) map[string]string {
	m := map[string]string{}
	for _, row := range r.Rows {
		m[row.Section+"/"+row.ID] = row.Action
	}
	return m
}
func editAward(t *testing.T, dir, id, name string) {
	t.Helper()
	path := filepath.Join(dir, "awards", id+".json")
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var a award
	require.NoError(t, decode(data, &a))
	a.Name = name
	require.NoError(t, atomicWrite(path, bytesOf(a)))
}

func TestValidateV2Pack_WhenCheckingAward_ExpectCatalogValidation(t *testing.T) {
	for _, tc := range []struct {
		name   string
		points int
		action string
	}{
		{"valid award", 5, "present"},
		{"zero points", 0, "invalid"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			// Arrange
			dir := t.TempDir()
			manifest := []byte("schema_version: 2\npack:\n  slug: test-pack\n")
			require.NoError(t, os.WriteFile(filepath.Join(dir, "pack.yaml"), manifest, 0o600))
			require.NoError(t, os.Mkdir(filepath.Join(dir, "awards"), 0o700))
			record := award{ID: "pilot", Name: "Pilot", Points: tc.points, SplashTemplate: "Well played!"}
			require.NoError(t, os.WriteFile(filepath.Join(dir, "awards", "pilot.json"), bytesOf(record), 0o600))

			// Act
			result := transfer(t, nil, Options{Action: "validate", Dir: dir})

			// Assert
			require.Equal(t, 2, result.Version)
			require.Equal(t, "test-pack", result.Slug)
			require.Equal(t, map[string]string{"awards/pilot": tc.action}, actions(result), "%+v", result.Rows)
			require.Equal(t, tc.action == "invalid", result.HasSkips())
		})
	}
}

func TestIndependentEditsAndConflicts(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	profile := testProfile(t)
	dir := filepath.Join(t.TempDir(), "repo")
	o := Options{Action: "export", Dir: dir, Sections: []string{"awards"}}
	require.False(t, transfer(t, profile, o).HasSkips())
	editAward(t, dir, "joke", "Repository joke")
	editAward(t, dir, "clutch", "Repository clutch")
	a, err := profile.DB.GetAward("joke")
	require.NoError(t, err)
	a.Name = "Local joke"
	_, err = profile.DB.UpdateAward(store.UpdateAwardInput(*a))
	require.NoError(t, err)
	statuses := actions(transfer(t, profile, o))
	require.Equal(t, "conflict", statuses["awards/joke"])
	require.Equal(t, "keep", statuses["awards/clutch"])
	o.Action = "import"
	o.DryRun = true
	preview := transfer(t, profile, o)
	require.Equal(t, "update", actions(preview)["awards/clutch"])
	a, err = profile.DB.GetAward("clutch")
	require.NoError(t, err)
	require.NotEqual(t, "Repository clutch", a.Name)
	editAward(t, dir, "clutch", "Final clutch")
	o.Expected = preview.Token
	o.DryRun = false
	_, err = Run(context.Background(), profile, o)
	require.ErrorContains(t, err, "changed since preview")
	o.Expected = ""
	r := transfer(t, profile, o)
	require.Equal(t, "conflict", actions(r)["awards/joke"])
	a, err = profile.DB.GetAward("clutch")
	require.NoError(t, err)
	require.Equal(t, "Final clutch", a.Name)
	a, err = profile.DB.GetAward("joke")
	require.NoError(t, err)
	require.Equal(t, "Local joke", a.Name)
	o.KeepProfile = []string{"awards/joke"}
	o.DryRun = true
	accepted := transfer(t, profile, o)
	require.Equal(t, "accepted", actions(accepted)["awards/joke"])
	skip := o
	skip.KeepProfile = nil
	require.Equal(t, "conflict", actions(transfer(t, profile, skip))["awards/joke"])
	o.Expected = accepted.Token
	o.DryRun = false
	require.Equal(t, "accepted", actions(transfer(t, profile, o))["awards/joke"])
	require.Equal(t, "same", actions(transfer(t, profile, skip))["awards/joke"])
	packData, err := os.ReadFile(filepath.Join(dir, "awards", "joke.json"))
	require.NoError(t, err)
	require.Contains(t, string(packData), "Repository joke")
	a, err = profile.DB.GetAward("joke")
	require.NoError(t, err)
	require.Equal(t, "Local joke", a.Name)
	o.Expected = ""
	o.KeepProfile = nil
	o.Action = "export"
	require.Equal(t, "conflict", actions(transfer(t, profile, o))["awards/joke"])
	editAward(t, dir, "joke", "Revised repository joke")
	o.Action = "import"
	require.Equal(t, "conflict", actions(transfer(t, profile, o))["awards/joke"])
	o.Resolve = []string{"awards/joke"}
	require.Equal(t, "update", actions(transfer(t, profile, o))["awards/joke"])
	o.Action = "export"
	o.Resolve = nil
	for _, row := range transfer(t, profile, o).Rows {
		require.Equal(t, "same", row.Action)
	}
	require.NoError(t, os.Remove(filepath.Join(dir, "awards", "joke.json")))
	require.Equal(t, "conflict", actions(transfer(t, profile, o))["awards/joke"])
	require.NoFileExists(t, filepath.Join(dir, "awards", "joke.json"))
}

func TestKeepDeletedProfileRecord(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	profile := testProfile(t)
	o := Options{Action: "export", Dir: filepath.Join(t.TempDir(), "pack"), Sections: []string{"awards"}, IDs: []string{"joke"}}
	transfer(t, profile, o)
	require.NoError(t, profile.DB.DeleteAward("joke"))
	o.Action = "import"
	o.DryRun = true
	conflict := transfer(t, profile, o)
	require.Equal(t, "conflict", conflict.Rows[0].Action)
	require.True(t, conflict.Rows[0].Selectable)
	o.KeepProfile = []string{"awards/joke"}
	o.Snapshot = conflict.Snapshot
	editAward(t, o.Dir, "joke", "Revised")
	_, err := Run(context.Background(), profile, o)
	require.ErrorContains(t, err, "changed since preview")
	o.Snapshot = ""
	o.DryRun = false
	require.Equal(t, "accepted", transfer(t, profile, o).Rows[0].Action)
	o.KeepProfile = nil
	require.Equal(t, "same", transfer(t, profile, o).Rows[0].Action)
	_, err = profile.DB.GetAward("joke")
	require.ErrorIs(t, err, store.ErrAwardNotFound)
	editAward(t, o.Dir, "joke", "Final")
	require.Equal(t, "conflict", transfer(t, profile, o).Rows[0].Action)
	o.Resolve = []string{"awards/joke"}
	require.Equal(t, "create", transfer(t, profile, o).Rows[0].Action)
}

func TestAchievementBackupRestoresDependenciesAndRevisions(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	src := testProfile(t)
	dst := testProfile(t)
	dir := filepath.Join(t.TempDir(), "pack")
	o := Options{Dir: dir, Action: "export", Sections: []string{"achievements"}, IDs: []string{"achievement_on_point"}}
	r := transfer(t, src, o)
	require.False(t, r.HasSkips())
	require.Len(t, r.Rows, 2)
	require.FileExists(t, filepath.Join(dir, "awards", "on_point.json"))
	a, err := src.DB.GetAchievement("achievement_on_point")
	require.NoError(t, err)
	path := filepath.Join(dir, "achievements", a.ID+".json")
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var rule achievement
	require.NoError(t, decode(data, &rule))
	o.Action = "import"
	require.False(t, transfer(t, dst, o).HasSkips())
	rule.Target++
	require.NoError(t, atomicWrite(path, bytesOf(rule)))
	require.False(t, transfer(t, dst, o).HasSkips())
	restored, err := dst.DB.GetAchievement(rule.ID)
	require.NoError(t, err)
	require.Equal(t, a.ActiveRevision+1, restored.ActiveRevision)
	require.Equal(t, "same", actions(transfer(t, dst, o))["achievements/"+a.ID])
	rule.Target = 0
	require.NoError(t, atomicWrite(path, bytesOf(rule)))
	require.True(t, transfer(t, nil, Options{Action: "validate", Dir: dir}).HasSkips())
}

func TestBusyProfileUsesSameLockWithDifferentCache(t *testing.T) {
	dir := t.TempDir()
	lock, err := packlock.Profile(dir, false)
	require.NoError(t, err)
	defer func() { require.NoError(t, lock.Close()) }()
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	_, err = packlock.Profile(dir, true)
	require.ErrorContains(t, err, "busy")
}

func TestImplicitAwardUsesExistingDefinition(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	p := testProfile(t)
	dir := filepath.Join(t.TempDir(), "pack")
	o := Options{Action: "export", Dir: dir, Sections: []string{"achievements"}, IDs: []string{"achievement_on_point"}}
	transfer(t, p, o)
	editAward(t, dir, "on_point", "Other points")
	o.Action = "import"
	r := transfer(t, p, o)
	require.Equal(t, "keep", actions(r)["awards/on_point"])
	local, err := p.DB.GetAward("on_point")
	require.NoError(t, err)
	require.NotEqual(t, "Other points", local.Name)
	o.ReplaceExisting = true
	require.Equal(t, "keep", actions(transfer(t, p, o))["awards/on_point"])
	o.Resolve = []string{"awards/on_point"}
	require.Equal(t, "update", actions(transfer(t, p, o))["awards/on_point"])
}

func TestExportWithReplacementPreservesUnselectedAndPackOnlyRecords(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	p := testProfile(t)
	dir := filepath.Join(t.TempDir(), "pack")
	o := Options{Action: "export", Dir: dir, Sections: []string{"awards"}}
	require.False(t, transfer(t, p, o).HasSkips())
	read := func(id string) []byte {
		t.Helper()
		data, err := os.ReadFile(filepath.Join(dir, "awards", id+".json"))
		require.NoError(t, err)
		return data
	}
	original := read("clutch")
	restored := read("joke")
	packOnly := read("meme")
	require.NoError(t, p.DB.DeleteAward("meme"))
	require.NoError(t, os.Remove(filepath.Join(dir, "awards", "joke.json")))
	editAward(t, dir, "clutch", "Git version")
	editAward(t, dir, "advice", "Outside selection")
	other := read("advice")
	edited := read("clutch")
	o.IDs = []string{"clutch", "joke", "meme"}
	o.DryRun = true
	normal := transfer(t, p, o)
	require.Equal(t, "keep", actions(normal)["awards/clutch"])
	o.ReplaceExisting, o.DryRun, o.Expected = true, false, normal.Token
	_, err := Run(t.Context(), p, o)
	require.ErrorContains(t, err, "changed since preview")
	o.DryRun, o.Expected = true, ""
	preview := transfer(t, p, o)
	require.Equal(t, map[string]string{"awards/clutch": "update", "awards/joke": "create", "awards/meme": "keep"}, actions(preview))
	require.Equal(t, edited, read("clutch"))
	require.NoFileExists(t, filepath.Join(dir, "awards", "joke.json"))
	o.DryRun, o.Expected = false, preview.Token
	require.Equal(t, actions(preview), actions(transfer(t, p, o)))
	require.Equal(t, original, read("clutch"))
	require.Equal(t, restored, read("joke"))
	require.Equal(t, other, read("advice"))
	require.Equal(t, packOnly, read("meme"))
	o.Expected, o.ReplaceExisting = "", false
	require.Equal(t, "same", actions(transfer(t, p, o))["awards/clutch"])
}

func TestExportWithReplacementPreservesImplicitDependency(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	p := testProfile(t)
	o := Options{Action: "export", Dir: filepath.Join(t.TempDir(), "pack"), Sections: []string{"achievements"}, IDs: []string{"achievement_on_point"}, ReplaceExisting: true}
	require.Equal(t, "create", actions(transfer(t, p, o))["awards/on_point"])
	local, err := p.DB.GetAward("on_point")
	require.NoError(t, err)
	local.Name = "Local change"
	_, err = p.DB.UpdateAward(store.UpdateAwardInput(*local))
	require.NoError(t, err)
	require.Equal(t, "keep", actions(transfer(t, p, o))["awards/on_point"])
	o.Resolve = []string{"awards/on_point"}
	require.Equal(t, "update", actions(transfer(t, p, o))["awards/on_point"])
}

func TestImport_WhenReplacingSelectedAwards_ExpectLocalOnlyAndUnselectedAwardsPreserved(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	p := testProfile(t)
	dir := filepath.Join(t.TempDir(), "pack")
	o := Options{Action: "export", Dir: dir, Sections: []string{"awards"}}
	require.False(t, transfer(t, p, o).HasSkips())
	for _, id := range []string{"clutch", "advice"} {
		local, err := p.DB.GetAward(id)
		require.NoError(t, err)
		local.Name = "Local " + id
		_, err = p.DB.UpdateAward(store.UpdateAwardInput(*local))
		require.NoError(t, err)
	}
	require.NoError(t, p.DB.DeleteAward("joke"))
	require.NoError(t, os.Remove(filepath.Join(dir, "awards", "meme.json")))
	editAward(t, dir, "clutch", "Pack clutch")
	editAward(t, dir, "advice", "Pack advice")

	o.Action, o.DryRun = "import", true
	o.IDs = []string{"clutch", "joke", "meme"}
	normal := transfer(t, p, o)
	require.Equal(t, "conflict", actions(normal)["awards/clutch"])
	o.ReplaceExisting, o.DryRun, o.Expected = true, false, normal.Token
	_, err := Run(context.Background(), p, o)
	require.ErrorContains(t, err, "changed since preview")

	o.DryRun, o.Expected = true, ""
	preview := transfer(t, p, o)
	require.Equal(t, map[string]string{"awards/clutch": "update", "awards/joke": "create", "awards/meme": "keep"}, actions(preview))
	o.DryRun, o.Expected = false, preview.Token
	require.Equal(t, actions(preview), actions(transfer(t, p, o)))

	for id, name := range map[string]string{"clutch": "Pack clutch", "advice": "Local advice"} {
		saved, err := p.DB.GetAward(id)
		require.NoError(t, err)
		require.Equal(t, name, saved.Name)
	}
	for _, id := range []string{"joke", "meme"} {
		_, err := p.DB.GetAward(id)
		require.NoError(t, err)
	}
}

func TestKeywordRulesTravelWithHostContent(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	src, dst := testProfile(t), testProfile(t)
	dst.Fresh = true
	require.NoError(t, os.MkdirAll(src.Paths.AssetsDir, 0700))
	asset := "asset_test.png"
	f, err := os.Create(filepath.Join(src.Paths.AssetsDir, asset))
	require.NoError(t, err)
	require.NoError(t, png.Encode(f, image.NewRGBA(image.Rect(0, 0, 2, 2))))
	require.NoError(t, f.Close())
	rule := config.KeywordRule{ID: "age", Name: "Age", CharacterID: "jake", ImageIDs: []string{"dry"}, Groups: [][]string{{"джейк"}, {"возраст", "сколько лет"}}, Enabled: true, AllowTypo: true, Instruction: "Answer with irony."}
	paused := rule
	paused.ID, paused.Enabled = "paused", false
	exact := rule
	exact.ID, exact.Groups, exact.AllowTypo, exact.ExactMatch, exact.PriorityOverNames = "winter", [][]string{{"Охотник Мороз", "Hunter Frost"}}, false, true, true
	rules := []config.KeywordRule{rule, paused, exact}
	require.NoError(t, src.Config.Mutate(func(c *config.Config) error {
		c.AIMessages.Characters = []config.AICharacter{{ID: "jake", Label: "Jake", DefaultDelivery: "dry", VoiceID: "voice", Images: []config.AIImage{{ID: "dry", Asset: asset}}}}
		c.AIMessages.KeywordRules = rules
		return nil
	}))
	o := Options{Action: "export", Dir: filepath.Join(t.TempDir(), "pack"), Sections: []string{"host"}}
	r := transfer(t, src, o)
	require.False(t, r.HasSkips(), "%+v", r.Rows)
	o.Action = "import"
	r = transfer(t, dst, o)
	require.False(t, r.HasSkips(), "%+v", r.Rows)
	require.Equal(t, rules, dst.Config.Snapshot().AIMessages.KeywordRules)
	restoredAsset := dst.Config.Snapshot().AIMessages.Characters[0].Images[0].Asset
	require.FileExists(t, filepath.Join(dst.Paths.AssetsDir, restoredAsset))
	original, err := os.ReadFile(filepath.Join(o.Dir, "host", "host.json"))
	require.NoError(t, err)
	o.Action = "export"
	o.Dir = filepath.Join(t.TempDir(), "restored")
	require.False(t, transfer(t, dst, o).HasSkips())
	restored, err := os.ReadFile(filepath.Join(o.Dir, "host", "host.json"))
	require.NoError(t, err)
	require.JSONEq(t, string(original), string(restored))
	require.NoError(t, persist(dst.DB, dst.Config, &host{StreamContext: "older pack"}, true))
	require.Equal(t, rules, dst.Config.Snapshot().AIMessages.KeywordRules)
}

func TestImport_WhenKeywordRuleGroupExceedsLimit_ExpectFieldErrorAndIndependentUpdate(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	p := testProfile(t)
	dir := filepath.Join(t.TempDir(), "pack")
	o := Options{Action: "export", Dir: dir, Sections: []string{"host", "awards"}}
	require.False(t, transfer(t, p, o).HasSkips())
	phrases := make([]string, 33)
	for i := range phrases {
		phrases[i] = "example"
	}
	incoming := host{StreamContext: "From pack", KeywordRules: []config.KeywordRule{{
		ID: "test", Name: "Test", Instruction: "Reply briefly.", Groups: [][]string{phrases},
	}}}
	require.NoError(t, atomicWrite(filepath.Join(dir, "host", "host.json"), bytesOf(incoming)))
	editAward(t, dir, "clutch", "Git clutch")

	validated := transfer(t, nil, Options{Action: "validate", Dir: dir, Sections: []string{"host"}})
	require.Len(t, validated.Rows, 1)
	require.Equal(t, "invalid", validated.Rows[0].Action)
	require.Contains(t, validated.Rows[0].ValidationErrors, "ai_messages.keyword_rules.0.groups.0")

	o.Action, o.DryRun = "import", true
	o.ReplaceExisting = true
	preview := transfer(t, p, o)
	o.DryRun, o.Expected = false, preview.Token
	applied := transfer(t, p, o)

	for _, report := range []Result{preview, applied} {
		require.Equal(t, "update", actions(report)["awards/clutch"])
		require.Equal(t, "conflict", actions(report)["host/host"])
		for _, row := range report.Rows {
			if row.Section == "host" {
				require.Equal(t, "Use 1–32 alternatives per phrase group.", row.ValidationErrors["ai_messages.keyword_rules.0.groups.0"])
				require.NotNil(t, row.Pack)
			}
		}
	}
	require.Empty(t, p.Config.Snapshot().AIMessages.KeywordRules)
	require.NotEqual(t, incoming.StreamContext, p.Config.Snapshot().AIMessages.StreamContext)
	saved, err := p.DB.GetAward("clutch")
	require.NoError(t, err)
	require.Equal(t, "Git clutch", saved.Name)
}

func TestDictionaryPackRoundTrip(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	source := testProfile(t)
	require.NoError(t, source.Config.Mutate(func(c *config.Config) error {
		c.AIMessages.Dictionaries = []config.Dictionary{{ID: "mechs", Name: "Mechs", Enabled: true}, {ID: "other", Name: "Other"}}
		c.AIMessages.Articles = []config.DictionaryArticle{{ID: "mad", DictionaryID: "mechs", Title: "Marauder", Text: "Reference", Aliases: []string{"MAD", "мародёр"}}}
		return nil
	}))
	dir := filepath.Join(t.TempDir(), "lore")
	o := Options{Action: "export", Sections: []string{"dictionaries"}, IDs: []string{"mechs"}, Dir: dir}
	require.False(t, transfer(t, source, o).HasSkips())
	fresh := testProfile(t)
	o.Action = "import"
	require.False(t, transfer(t, fresh, o).HasSkips())
	got := fresh.Config.Snapshot().AIMessages
	require.Equal(t, source.Config.Snapshot().AIMessages.Articles, got.Articles)
	require.Equal(t, source.Config.Snapshot().AIMessages.Dictionaries[:1], got.Dictionaries)
	o.Action = "export"
	require.Equal(t, map[string]string{"dictionaries/mechs": "same", "articles/mad": "same"}, actions(transfer(t, fresh, o)))
}

func TestDictionaryPackPreservesIndependentArticles(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	p := testProfile(t)
	defs := []config.DictionaryArticle{
		{ID: "a", DictionaryID: "mechs", Title: "Alpha", Text: "Initial A"},
		{ID: "b", DictionaryID: "mechs", Title: "Bravo", Text: "Initial B"},
	}
	require.NoError(t, p.Config.Mutate(func(c *config.Config) error {
		c.AIMessages.Dictionaries = []config.Dictionary{{ID: "mechs", Name: "Mechs", Enabled: true}}
		c.AIMessages.Articles = defs
		return nil
	}))
	dir := filepath.Join(t.TempDir(), "lore")
	o := Options{Action: "export", Sections: []string{"dictionaries"}, Dir: dir}
	require.False(t, transfer(t, p, o).HasSkips())
	require.NoError(t, p.Config.Mutate(func(c *config.Config) error { c.AIMessages.Articles[0].Text = "Local A"; return nil }))
	for _, a := range defs {
		a.Text = "Incoming " + a.Title
		require.NoError(t, atomicWrite(filepath.Join(dir, "articles", a.ID+".json"), bytesOf(a)))
	}
	o.Action = "import"
	result := actions(transfer(t, p, o))
	require.Equal(t, "conflict", result["articles/a"])
	require.Equal(t, "update", result["articles/b"])
	saved := p.Config.Snapshot().AIMessages.Articles
	require.Equal(t, "Local A", saved[0].Text)
	require.Equal(t, "Incoming Bravo", saved[1].Text)
	// An older pack without either section must preserve the catalog.
	empty := filepath.Join(t.TempDir(), "old")
	require.NoError(t, os.MkdirAll(empty, 0700))
	require.NoError(t, atomicWrite(filepath.Join(empty, "pack.yaml"), []byte("schema_version: 2\npack:\n  slug: old\n")))
	o.Dir = empty
	transfer(t, p, o)
	require.Equal(t, saved, p.Config.Snapshot().AIMessages.Articles)
}

func TestCharacterAchievementPackRoundTrip(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	src, dst := testProfile(t), testProfile(t)
	dir := filepath.Join(t.TempDir(), "pack")
	require.NoError(t, os.MkdirAll(src.Paths.AssetsDir, 0700))
	portrait, err := os.Create(filepath.Join(src.Paths.AssetsDir, "portrait.png"))
	require.NoError(t, err)
	require.NoError(t, png.Encode(portrait, image.NewRGBA(image.Rect(0, 0, 2, 2))))
	require.NoError(t, portrait.Close())
	require.NoError(t, src.Config.Mutate(func(c *config.Config) error {
		c.AIMessages.Characters = []config.AICharacter{{ChatAddress: &config.ChatAddress{Enabled: true, Names: []string{"Джейк", "Jake", "Призрак"}}, External: &config.ExternalCharacter{Enabled: true, VoiceNames: "Jake", Relationship: "Friend"}, ID: "jake", Label: "Jake", DefaultDelivery: "dry", VoiceID: "voice", Images: []config.AIImage{{ID: "dry", Asset: "portrait.png"}}}}
		return nil
	}))
	icon := "familiar.svg"
	svg := []byte(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>`)
	require.NoError(t, os.WriteFile(filepath.Join(src.Paths.AssetsDir, icon), svg, 0600))
	_, err = src.DB.CreateAchievement(store.CreateAchievementInput{ID: "familiar", Name: "Familiar", IconAsset: &icon, Enabled: true, Metric: store.ProgressionMetricCharacterReplyCount, SubjectID: "jake", Target: 10})
	require.NoError(t, err)
	o := Options{Action: "export", Dir: dir, Sections: []string{"achievements"}, IDs: []string{"familiar"}}
	require.False(t, transfer(t, src, o).HasSkips())
	require.FileExists(t, filepath.Join(dir, "characters", "jake.json"))
	o.Action = "import"
	require.False(t, transfer(t, dst, o).HasSkips())
	require.Equal(t, src.Config.Snapshot().AIMessages.Characters[0].ChatAddress, dst.Config.Snapshot().AIMessages.Characters[0].ChatAddress)
	require.Equal(t, src.Config.Snapshot().AIMessages.Characters[0].External, dst.Config.Snapshot().AIMessages.Characters[0].External)
	restored, err := dst.DB.GetAchievement("familiar")
	require.NoError(t, err)
	require.Equal(t, "jake", restored.Revision.SubjectID)
	require.Equal(t, 10, restored.Revision.Target)
	iconBytes, err := os.ReadFile(filepath.Join(dst.Paths.AssetsDir, restored.IconAsset))
	require.NoError(t, err)
	require.Equal(t, svg, iconBytes)
	o.Action = "export"
	require.Equal(t, map[string]string{"achievements/familiar": "same", "characters/jake": "same"}, actions(transfer(t, dst, o)))
	path := filepath.Join(dir, "achievements", "familiar.json")
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var old achievement
	require.NoError(t, decode(data, &old))
	old.Name = "Renamed"
	old.IconAsset = nil
	require.NoError(t, atomicWrite(path, bytesOf(old)))
	o.Action = "import"
	require.False(t, transfer(t, dst, o).HasSkips())
	updated, err := dst.DB.GetAchievement("familiar")
	require.NoError(t, err)
	require.Equal(t, "Renamed", updated.Name)
	require.Equal(t, restored.IconAsset, updated.IconAsset)
	require.Equal(t, restored.ActiveRevision, updated.ActiveRevision)
}

func TestScreenEffectCommandRoundTrip(t *testing.T) {
	t.Setenv("LOCALAPPDATA", t.TempDir())
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	source, target := testProfile(t), testProfile(t)
	original, err := source.DB.CreateCommand(store.CreateCommandInput{
		PhraseRule: &store.PhraseRule{Enabled: true, AllowTypo: true, Groups: [][]string{{"snow", "blizzard"}}, PauseSeconds: new(12)},
		DensityPct: new(185), Trigger: "blizzard", Action: store.CommandActionSnow, Enabled: true, DurationMs: 7250,
		CooldownSeconds: 60, Aliases: []string{"snow"},
	})
	require.NoError(t, err)
	opts := Options{Action: "export", Dir: t.TempDir(), Sections: []string{"commands"}}
	transfer(t, source, opts)
	opts.Action = "import"
	transfer(t, target, opts)
	got, err := target.DB.GetCommand(original.ID)
	require.NoError(t, err)
	require.Equal(t, original, got)
	opts.Action = "export"
	require.Equal(t, "same", actions(transfer(t, target, opts))["commands/"+original.ID])
	// A pack written before density was introduced can still update the command.
	path := filepath.Join(opts.Dir, "commands", original.ID+".json")
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var old command
	require.NoError(t, decode(data, &old))
	old.PhraseRule = nil
	old.DensityPct = nil
	old.DurationMs = 9000
	require.NoError(t, atomicWrite(path, bytesOf(old)))
	opts.Action = "import"
	require.Equal(t, "update", actions(transfer(t, target, opts))["commands/"+original.ID])
	got, err = target.DB.GetCommand(original.ID)
	require.NoError(t, err)
	require.Equal(t, 9000, got.DurationMs)
	require.Equal(t, original.DensityPct, got.DensityPct)
	require.Equal(t, original.PhraseRule, got.PhraseRule)
}

func TestFixedCharacterListPackRoundTrip(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	src, dst := testProfile(t), testProfile(t)
	dir := filepath.Join(t.TempDir(), "pack")
	cast := []string{"jake", "ryana", "fahad", "malthus", "bounty_hunter", "rom"}
	require.NoError(t, os.MkdirAll(src.Paths.AssetsDir, 0700))
	portrait, err := os.Create(filepath.Join(src.Paths.AssetsDir, "portrait.png"))
	require.NoError(t, err)
	require.NoError(t, png.Encode(portrait, image.NewRGBA(image.Rect(0, 0, 2, 2))))
	require.NoError(t, portrait.Close())
	require.NoError(t, src.Config.Mutate(func(c *config.Config) error {
		for _, id := range cast {
			c.AIMessages.Characters = append(c.AIMessages.Characters, config.AICharacter{ID: id, Label: id, DefaultDelivery: "dry", VoiceID: "voice", Images: []config.AIImage{{ID: "dry", Asset: "portrait.png"}}})
		}
		return nil
	}))
	_, err = src.DB.CreateAchievement(store.CreateAchievementInput{ID: "frequencies", Name: "На всех частотах", Metric: store.ProgressionMetricCharacterReplyCount, SubjectIDs: cast, Enabled: true})
	require.NoError(t, err)
	o := Options{Action: "export", Dir: dir, Sections: []string{"achievements"}, IDs: []string{"frequencies"}}
	require.False(t, transfer(t, src, o).HasSkips())
	for _, id := range cast {
		require.FileExists(t, filepath.Join(dir, "characters", id+".json"))
	}
	// A hand-authored pack may omit the derived target and use a different ID order.
	path := filepath.Join(dir, "achievements", "frequencies.json")
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var record map[string]any
	require.NoError(t, decode(data, &record))
	record["subject_ids"] = cast
	delete(record, "target")
	require.NoError(t, atomicWrite(path, bytesOf(record)))
	o.Action = "import"
	require.False(t, transfer(t, dst, o).HasSkips())
	a, err := dst.DB.GetAchievement("frequencies")
	require.NoError(t, err)
	require.ElementsMatch(t, cast, a.Revision.SubjectIDs)
	require.Equal(t, 6, a.Revision.Target)
	o.Action = "export"
	for _, action := range actions(transfer(t, dst, o)) {
		require.Equal(t, "same", action)
	}
	reexport := o
	reexport.Dir = filepath.Join(t.TempDir(), "restored")
	require.False(t, transfer(t, dst, reexport).HasSkips())
	restoredBytes, err := os.ReadFile(filepath.Join(reexport.Dir, "achievements", "frequencies.json"))
	require.NoError(t, err)
	var restored achievement
	require.NoError(t, decode(restoredBytes, &restored))
	require.ElementsMatch(t, cast, restored.SubjectIDs)
	require.Equal(t, len(cast), restored.Target)
	require.NoError(t, os.Remove(filepath.Join(dir, "characters", "rom.json")))
	o.Action = "import"
	fresh := testProfile(t)
	require.True(t, transfer(t, fresh, o).HasSkips())
	_, err = fresh.DB.GetAchievement("frequencies")
	require.ErrorIs(t, err, store.ErrAchievementNotFound)
}

func TestResponseAchievementResolvesImageAgainstEffectiveCharacter(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	profile := testProfile(t)
	require.NoError(t, os.MkdirAll(profile.Paths.AssetsDir, 0700))
	f, err := os.Create(filepath.Join(profile.Paths.AssetsDir, "asset_test.png"))
	require.NoError(t, err)
	require.NoError(t, png.Encode(f, image.NewRGBA(image.Rect(0, 0, 2, 2))))
	require.NoError(t, f.Close())
	ai := config.AICharacter{ID: "first", Label: "First", DefaultDelivery: "neutral", VoiceID: "voice", Images: []config.AIImage{{ID: "portrait", Asset: "asset_test.png"}}}
	second := ai
	second.ID = "second"
	second.Images = []config.AIImage{{ID: "invoice", Asset: "asset_test.png"}}
	require.NoError(t, profile.Config.Mutate(func(c *config.Config) error { c.AIMessages.Characters = []config.AICharacter{ai, second}; return nil }))
	dir := filepath.Join(t.TempDir(), "pack")
	o := Options{Action: "export", Dir: dir, Sections: []string{"achievements"}, External: true}
	require.False(t, transfer(t, profile, o).HasSkips())
	a := achievement{ID: "receipt", Name: "Receipt", Enabled: true, Secret: true, Metric: store.ProgressionMetricAIResponseCount, Target: 3, ReactionFilter: config.ReactionFilter{CharacterID: "first", ImageID: "invoice"}}
	path := filepath.Join(dir, "achievements", "receipt.json")
	require.NoError(t, atomicWrite(path, bytesOf(a)))
	o = Options{Action: "import", Dir: dir, Sections: []string{"achievements"}, IDs: []string{"receipt"}}
	report := transfer(t, profile, o)
	for _, r := range report.Rows {
		if r.Section == "achievements" {
			require.Contains(t, r.ValidationErrors, "image_id", "%+v", report.Rows)
		}
	}
	require.Equal(t, "conflict", actions(report)["achievements/receipt"])
	a.CharacterID = "second"
	require.NoError(t, atomicWrite(path, bytesOf(a)))
	require.Equal(t, "create", actions(transfer(t, profile, o))["achievements/receipt"])
	got, err := profile.DB.GetAchievement("receipt")
	require.NoError(t, err)
	require.Equal(t, a.ReactionFilter, got.Revision.ReactionFilter)
	require.True(t, got.Secret)
	require.Equal(t, 3, got.Revision.Target)
}

func TestEpisodePackRoundTrip(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	src, dst := testProfile(t), testProfile(t)
	require.NoError(t, os.MkdirAll(src.Paths.AssetsDir, 0700))
	f, err := os.Create(filepath.Join(src.Paths.AssetsDir, "pilot.png"))
	require.NoError(t, err)
	require.NoError(t, png.Encode(f, image.NewRGBA(image.Rect(0, 0, 2, 2))))
	require.NoError(t, f.Close())
	audio := make([]byte, 44+8000*2)
	copy(audio, "RIFF")
	binary.LittleEndian.PutUint32(audio[4:], uint32(len(audio)-8))
	copy(audio[8:], "WAVEfmt ")
	binary.LittleEndian.PutUint32(audio[16:], 16)
	binary.LittleEndian.PutUint16(audio[20:], 1)
	binary.LittleEndian.PutUint16(audio[22:], 1)
	binary.LittleEndian.PutUint32(audio[24:], 8000)
	binary.LittleEndian.PutUint32(audio[28:], 16000)
	binary.LittleEndian.PutUint16(audio[32:], 2)
	binary.LittleEndian.PutUint16(audio[34:], 16)
	copy(audio[36:], "data")
	binary.LittleEndian.PutUint32(audio[40:], uint32(len(audio)-44))

	require.NoError(t, os.WriteFile(filepath.Join(src.Paths.AssetsDir, "take.wav"), audio, 0600))
	require.NoError(t, src.Config.Mutate(func(c *config.Config) error {
		c.AIMessages.Characters = []config.AICharacter{{ID: "pilot", Label: "Pilot", VoiceID: "test", DefaultDelivery: "dry", Images: []config.AIImage{{ID: "dry", Asset: "pilot.png"}}}}
		c.AIMessages.Episodes = []config.Episode{{ID: "first", Title: "First", Scenes: []config.Scene{{ID: "intro", Title: "Intro", ScriptOnly: []string{"pilot"}, Cast: map[string]string{"pilot": "secret"}, Cues: []config.Cue{{ID: "hello", Kind: "line", Text: "Hello", Character: "pilot", Image: "dry", Audio: "take.wav", Take: "signature", Inputs: config.TakeInputs{Character: "pilot", Text: "Hello", Voice: "test", Delivery: "dry", Image: "dry"}}}}}}}
		return nil
	}))
	o := Options{Action: "export", Dir: filepath.Join(t.TempDir(), "pack"), Sections: []string{"episodes"}}
	result := transfer(t, src, o)
	require.False(t, result.HasSkips(), "%+v", result.Rows)
	o.Action = "import"
	require.False(t, transfer(t, dst, o).HasSkips())
	episodes := dst.Config.Snapshot().AIMessages.Episodes
	require.Len(t, episodes, 1)
	require.Equal(t, []string{"pilot"}, episodes[0].Scenes[0].ScriptOnly)
	q := episodes[0].Scenes[0].Cues[0]
	require.Equal(t, "hello", q.ID)
	require.Equal(t, src.Config.Snapshot().AIMessages.Episodes[0].Scenes[0].Cues[0].Inputs, q.Inputs)
	require.Equal(t, "signature", q.Take)
	data, err := os.ReadFile(filepath.Join(dst.Paths.AssetsDir, q.Audio))
	require.NoError(t, err)
	require.Equal(t, audio, data)
	o.Action = "export"
	require.False(t, transfer(t, dst, o).HasSkips())
	require.Equal(t, "same", actions(transfer(t, dst, o))["episodes/first"])
}

func TestCharacterImport_OmittedChatAddressPreservesNames(t *testing.T) {
	p := testProfile(t)
	ch := config.AICharacter{ID: "jake", Label: "Jake", VoiceID: "pilot", DefaultDelivery: "neutral", Images: []config.AIImage{{ID: "dry", Asset: "portrait.png"}}}
	address := &config.ChatAddress{Enabled: true, Names: []string{"Джейк", "Jake"}}
	require.NoError(t, p.Config.Mutate(func(c *config.Config) error {
		c.AIMessages.Characters = []config.AICharacter{ch}
		c.AIMessages.Characters[0].ChatAddress = address
		return nil
	}))
	ch.Label = "Pilot"
	require.NoError(t, persist(p.DB, p.Config, &character{AICharacter: ch}, true))
	saved := p.Config.Snapshot().AIMessages.Characters[0]
	require.Equal(t, "Pilot", saved.Label)
	require.Equal(t, address, saved.ChatAddress)
}
