package contentpack

import (
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

var reactionC = config.ReactionFilter{ResponseType: "keyword_reaction", CharacterID: "pilot", RuleID: "landing"}

func collectionPack(t *testing.T) Options {
	t.Helper()
	src := testProfile(t)
	require.NoError(t, os.MkdirAll(src.Paths.AssetsDir, 0700))
	f, err := os.Create(filepath.Join(src.Paths.AssetsDir, "asset_test.png"))
	require.NoError(t, err)
	require.NoError(t, png.Encode(f, image.NewRGBA(image.Rect(0, 0, 2, 2))))
	require.NoError(t, f.Close())
	var images []config.AIImage
	portraits := []string{"pose1", "pose2", "pose3", "pose4"}
	commands := []string{"run1", "run2", "run3"}
	for _, id := range portraits {
		images = append(images, config.AIImage{ID: id, Asset: "asset_test.png"})
	}
	require.NoError(t, src.Config.Mutate(func(c *config.Config) error {
		c.AIMessages.Characters = []config.AICharacter{{ID: "pilot", Label: "Pilot", VoiceID: "voice", DefaultDelivery: "neutral", Images: images}}
		c.AIMessages.KeywordRules = []config.KeywordRule{{ID: "landing", Name: "Landing", Enabled: true, CharacterID: "pilot", Groups: [][]string{{"landing"}}, Instruction: "Welcome."}}
		return nil
	}))
	var changes []store.AchievementChange
	add := func(id string, metric store.ProgressionMetric, ids []string, subject string, filter config.ReactionFilter) {
		changes = append(changes, store.AchievementChange{Create: true, Input: store.CreateAchievementInput{ID: id, Name: id, Enabled: true, Announce: true, Secret: id != "a_set" && id != "b_set", Metric: metric, SubjectIDs: ids, SubjectID: subject, ReactionFilter: filter, Target: max(1, len(ids)), Repeatable: id == "pose1" || id == "run1"}})
	}
	add("a_final", store.ProgressionMetricAchievementAll, []string{"a_set", "b_set", "c_secret"}, "", config.ReactionFilter{})
	add("a_set", store.ProgressionMetricAchievementAll, portraits, "", config.ReactionFilter{})
	add("b_set", store.ProgressionMetricAchievementAll, commands, "", config.ReactionFilter{})
	add("c_secret", store.ProgressionMetricAIResponseCount, nil, "", reactionC)
	for _, id := range portraits {
		add(id, store.ProgressionMetricAIResponseCount, nil, "", config.ReactionFilter{CharacterID: "pilot", ImageID: id})
	}
	for _, id := range commands {
		_, err := src.DB.CreateCommand(store.CreateCommandInput{ID: id, Trigger: id, Enabled: true, SplashTemplate: "{viewer}", DurationMs: 3000})
		require.NoError(t, err)
		add(id, store.ProgressionMetricCommandCount, nil, id, config.ReactionFilter{})
	}
	require.NoError(t, src.DB.SaveAchievements(changes))
	o := Options{Action: "export", Dir: filepath.Join(t.TempDir(), "pack"), Sections: []string{"achievements"}, IDs: []string{"a_final"}}
	r := transfer(t, src, o)
	require.False(t, r.HasSkips(), "%+v", r.Rows)
	for id, want := range map[string]string{
		"a_set":   `{"id":"a_set","name":"a_set","description":"","enabled":true,"secret":false,"announce":true,"repeatable":false,"metric":"achievement_all","subject_ids":["pose1","pose2","pose3","pose4"],"target":4}`,
		"a_final": `{"id":"a_final","name":"a_final","description":"","enabled":true,"secret":true,"announce":true,"repeatable":false,"metric":"achievement_all","subject_ids":["a_set","b_set","c_secret"],"target":3}`,
	} {
		data, err := os.ReadFile(filepath.Join(o.Dir, "achievements", id+".json"))
		require.NoError(t, err)
		require.JSONEq(t, want, string(data))
	}
	o.Action = "validate"
	r = transfer(t, nil, o)
	require.False(t, r.HasSkips(), "%+v", r.Rows)
	o.Action = "import"
	o.Host = true
	return o
}

func dispatchCollection(t *testing.T, db *store.Store, user, message string, filter config.ReactionFilter) *store.ReplyProgression {
	t.Helper()
	now := time.Now()
	record := store.AIRecord{ID: uuid.NewString(), ViewerID: "twitch:" + user, Revision: 1, State: "ready", CreatedAt: now, UpdatedAt: now, Payload: []byte("{}")}
	require.NoError(t, db.CreateAIRecord(t.Context(), record, record.ID))
	record.State = "dispatched"
	record.Revision++
	result, err := db.DispatchAIResponse(t.Context(), record, 1, "twitch", message, user, filter)
	require.NoError(t, err)
	require.NotNil(t, result)
	return result
}

func TestCollectionRoundTripAndLiveUnlocks(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	o := collectionPack(t)
	for _, prior := range []bool{false, true} {
		t.Run(map[bool]string{true: "prior reaction", false: "reaction last"}[prior], func(t *testing.T) {
			p := testProfile(t)
			p.Fresh = true
			db := p.DB
			if prior {
				only := o
				only.IDs = []string{"c_secret"}
				r := transfer(t, p, only)
				require.False(t, r.HasSkips(), "%+v", r.Rows)
				require.Len(t, dispatchCollection(t, db, "alice", "prior", reactionC).Bundle.Unlocks, 1)
				p.Fresh = false
			}
			preview := o
			preview.DryRun = true
			r := transfer(t, p, preview)
			require.False(t, r.HasSkips(), "%+v", r.Rows)
			_, lookupErr := db.GetAchievement("a_final")
			require.ErrorIs(t, lookupErr, store.ErrAchievementNotFound)
			r = transfer(t, p, o)
			require.False(t, r.HasSkips(), "%+v", r.Rows)
			reexport := o
			reexport.Dir = filepath.Join(t.TempDir(), "copy")
			reexport.Action = "export"
			require.False(t, transfer(t, p, reexport).HasSkips())
			reexport.Action = "import"
			copyProfile := testProfile(t)
			copyProfile.Fresh = true
			require.False(t, transfer(t, copyProfile, reexport).HasSkips())
			for _, id := range []string{"a_final", "a_set", "b_set", "c_secret", "pose1", "run1"} {
				a, err := db.GetAchievement(id)
				require.NoError(t, err)
				b, err := copyProfile.DB.GetAchievement(id)
				require.NoError(t, err)
				require.Equal(t, a.Revision.SubjectIDs, b.Revision.SubjectIDs)
				require.Equal(t, a.Revision.ReactionFilter, b.Revision.ReactionFilter)
				require.Equal(t, a.Revision.SubjectID, b.Revision.SubjectID)
			}
			pose := func(image string) config.ReactionFilter {
				return config.ReactionFilter{CharacterID: "pilot", ImageID: image, ResponseType: "character_reply"}
			}
			viewer := dispatchCollection(t, db, "alice", "first", pose("pose1")).ViewerID
			require.Empty(t, dispatchCollection(t, db, "alice", "first", pose("pose2")).Bundle.Unlocks)
			for range 3 {
				dispatchCollection(t, db, "alice", uuid.NewString(), pose("pose1"))
			}
			dispatchCollection(t, db, "bob", "other", pose("pose2"))
			dispatchCollection(t, db, "alice", "wrong", pose("other"))
			fire := func(id string) store.ProgressionResultBundle {
				b, err := db.AppendInteractionEventResult(store.AppendInteractionEventInput{Kind: store.InteractionEventCommand, ViewerID: viewer, CommandID: id, CommandTrigger: id, Now: time.Now()})
				require.NoError(t, err)
				return b
			}
			for range 3 {
				fire("run1")
			}
			progress, err := db.GetViewerProgression(viewer)
			require.NoError(t, err)
			values := map[string]int{}
			for _, a := range progress.Achievements {
				values[a.Definition.ID] = a.Value
			}
			require.Equal(t, 1, values["a_set"])
			require.Equal(t, 1, values["b_set"])
			require.NoError(t, db.StartSession(time.Now()))
			auto := pose("pose2")
			auto.ResponseType = "keyword_reaction"
			auto.RuleID = "other"
			dispatchCollection(t, db, "alice", "auto", auto)
			dispatchCollection(t, db, "alice", "three", pose("pose3"))
			dispatchCollection(t, db, "alice", "four", pose("pose4"))
			fire("run2")
			last := fire("run3")
			want := []string{"run3", "b_set", "a_final"}
			if !prior {
				require.Len(t, last.Unlocks, 2)
				require.Empty(t, dispatchCollection(t, db, "alice", "direct", pose("other")).Bundle.Unlocks)
				last = dispatchCollection(t, db, "alice", "last", reactionC).Bundle
				want = []string{"c_secret", "a_final"}
			}
			var got []string
			for _, u := range last.Unlocks {
				require.False(t, u.Backfilled)
				got = append(got, u.AchievementID)
			}
			require.Equal(t, want, got)
			xp, err := db.ProgressionMetricValue(viewer, store.ProgressionMetricXP, "")
			require.NoError(t, err)
			require.Zero(t, xp)
			require.NoError(t, db.Close())
			reopened, err := store.Open(p.Paths.DBPath, store.OpenOptions{})
			require.NoError(t, err)
			t.Cleanup(func() { require.NoError(t, reopened.Close()) })
			db = reopened
			require.NoError(t, db.ReconcileProgression(t.Context(), 1))
			require.Empty(t, fire("run3").Unlocks)
			history, err := db.ListAchievementUnlocks(viewer)
			require.NoError(t, err)
			finals := 0
			for _, u := range history {
				if u.AchievementID == "a_final" {
					finals++
				}
			}
			require.Equal(t, 1, finals)
		})
	}
}

func TestCollectionImportRejectsBrokenChains(t *testing.T) {
	t.Setenv("XDG_CACHE_HOME", t.TempDir())
	dir := t.TempDir()
	require.NoError(t, os.WriteFile(filepath.Join(dir, "pack.yaml"), []byte("schema_version: 2\npack:\n  slug: collections\n"), 0600))
	write := func(a achievement) {
		require.NoError(t, atomicWrite(filepath.Join(dir, "achievements", a.ID+".json"), bytesOf(a)))
	}
	p := testProfile(t)
	leaf := store.CreateAchievementInput{ID: "leaf", Name: "Leaf", Metric: store.ProgressionMetricMessageCount, Target: 3, Enabled: true}
	_, err := p.DB.CreateAchievement(leaf)
	require.NoError(t, err)
	_, err = p.DB.CreateAchievement(store.CreateAchievementInput{ID: "existing", Name: "Existing", Metric: store.ProgressionMetricAchievementAll, SubjectIDs: []string{"leaf"}})
	require.NoError(t, err)
	write(achievement{ID: "new_leaf", Name: "New", Metric: store.ProgressionMetricXP, Target: 10})
	o := Options{Dir: dir, Action: "validate"}
	for _, dep := range []string{"absent", "existing", "leaf"} {
		write(achievement{ID: "leaf", Name: "Leaf", Metric: store.ProgressionMetricAchievementAll, SubjectIDs: []string{"new_leaf", dep}})
		check := actions(transfer(t, nil, o))
		if dep == "leaf" {
			require.Equal(t, "invalid", check["achievements/leaf"])
		} else {
			require.Equal(t, "external", check["achievements/"+dep])
		}
		for _, preview := range []bool{true, false} {
			result := transfer(t, p, Options{Dir: dir, Action: "import", ReplaceExisting: true, DryRun: preview})
			require.Equal(t, "conflict", actions(result)["achievements/leaf"], "%+v", result.Rows)
			require.Equal(t, "conflict", actions(result)["achievements/new_leaf"])
			_, err = p.DB.GetAchievement("new_leaf")
			require.ErrorIs(t, err, store.ErrAchievementNotFound)
			got, err := p.DB.GetAchievement("leaf")
			require.NoError(t, err)
			require.Equal(t, 1, got.ActiveRevision)
		}
	}
	// Reversing the old edge is valid when both changes are applied together.
	write(achievement{ID: "leaf", Name: "Leaf", Metric: store.ProgressionMetricAchievementAll, SubjectIDs: []string{"existing", "new_leaf"}})
	write(achievement{ID: "existing", Name: "Existing", Metric: store.ProgressionMetricXP, Target: 2})
	r := transfer(t, p, Options{Dir: dir, Action: "import", ReplaceExisting: true})
	require.False(t, r.HasSkips(), "%+v", r.Rows)
}
