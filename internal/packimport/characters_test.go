package packimport_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
	"github.com/mechastrider/comm-relay/internal/packimport"
	"github.com/mechastrider/comm-relay/internal/store"
)

func TestCharacterPack_WhenRestoredTwice_ExpectPortablePortraitAndBinding(t *testing.T) {
	// Arrange
	pack := exportTestCharacterPack(t)
	paths := packimport.ResolveConfigPaths(t.TempDir())
	target := openPackTestStore(t, paths.DBPath)

	// Act
	plan, err := packimport.Apply(pack, target, paths.AssetsDir, packimport.ApplyOptions{DryRun: true})
	require.NoError(t, err)
	empty, err := target.LoadProfile()
	require.NoError(t, err)
	require.Nil(t, empty)
	require.NoDirExists(t, paths.AssetsDir)
	require.Equal(t, []packimport.PlannedCharacter{{ID: "jake", Kind: packimport.ActionCreate}}, plan.PlannedCharacters)

	_, err = packimport.Apply(pack, target, paths.AssetsDir, packimport.ApplyOptions{})
	require.NoError(t, err)
	after, err := target.LoadProfile()
	require.NoError(t, err)
	again, err := packimport.Apply(pack, target, paths.AssetsDir, packimport.ApplyOptions{})
	require.NoError(t, err)
	reloaded, err := target.LoadProfile()
	require.NoError(t, err)

	// Assert
	require.Equal(t, []packimport.PlannedCharacter{{ID: "jake", Kind: packimport.ActionSkip}}, again.PlannedCharacters)
	require.Equal(t, after.AIMessages, reloaded.AIMessages)
	require.Equal(t, "test-model", reloaded.AIMessages.LLM.Model)
	require.Equal(t, []config.AICommand{{Trigger: "askjake", CharacterID: "jake", Enabled: true}}, reloaded.AIMessages.Commands)
	require.Len(t, reloaded.AIMessages.Characters, 1)
	ch := reloaded.AIMessages.Characters[0]
	require.Equal(t, "voice-id", ch.VoiceID)
	require.Equal(t, "askjake", ch.ChatName)
	require.Empty(t, reloaded.AIMessages.HostID)
	require.Empty(t, reloaded.AIMessages.Reactions)
	require.Len(t, ch.Images, 1)
	image := ch.Images[0]
	require.Empty(t, image.CommandID)
	require.Equal(t, "fullscreen", image.Style.Layout)
	require.Equal(t, 70, image.Style.SoundVolume)
	require.FileExists(t, filepath.Join(paths.AssetsDir, image.Asset))
	require.Zero(t, reloaded.AIMessages.Moderation)
	require.Zero(t, reloaded.AIMessages.Dialogue)
	_, err = packimport.ExportCharacters(pack, paths)
	require.NoError(t, err)
	assertPortableSettings(t, pack.Dir())
	_, err = packimport.LoadPackDir(pack.Dir())
	require.NoError(t, err)
}

func TestCharacterPack_WhenTriggerConflicts_ExpectNoCatalogChanges(t *testing.T) {
	// Arrange
	pack := exportTestCharacterPack(t)
	paths := packimport.ResolveConfigPaths(t.TempDir())
	target := openPackTestStore(t, paths.DBPath)
	_, err := target.CreateCommand(store.CreateCommandInput{
		Trigger: "existing", Aliases: []string{"askjake"}, Enabled: true,
		Action: store.CommandActionShowLeaderboard, SplashTemplate: "Existing command", DurationMs: 5000,
	})
	require.NoError(t, err)
	before, err := target.ListCommands()
	require.NoError(t, err)

	// Act
	_, err = packimport.Apply(pack, target, paths.AssetsDir, packimport.ApplyOptions{})

	// Assert
	require.ErrorContains(t, err, "!askjake conflicts")
	after, err := target.ListCommands()
	require.NoError(t, err)
	require.Equal(t, before, after)
	require.NoDirExists(t, paths.AssetsDir)
}

func exportTestCharacterPack(t *testing.T) *packimport.Pack {
	t.Helper()
	packDir := writeTestPackDir(t, false)
	pack, err := packimport.LoadPackDir(packDir)
	require.NoError(t, err)
	paths := packimport.ResolveConfigPaths(t.TempDir())
	source := openPackTestStore(t, paths.DBPath)
	asset, err := overlayassets.Save(paths.AssetsDir, overlayassets.KindAlertImage, tinyPNGBytes())
	require.NoError(t, err)
	command, err := source.CreateCommand(store.CreateCommandInput{
		Trigger: "portrait", Enabled: false, Action: store.CommandActionAlert,
		SplashTemplate: "Portrait", ImageAsset: asset, DurationMs: 5000,
		Layout: "fullscreen", ImageFit: "contain", ImageSizePct: 90, SoundVolume: 70,
	})
	require.NoError(t, err)
	cfg := config.Default()
	cfg.AIMessages.Moderation = config.ModerationSettings{Profile: "custom", Custom: "private operator instructions"}
	cfg.AIMessages.Dialogue = config.DialogueSettings{Window: 7, Warn: 15}
	cfg.AIMessages.LLM.Model = "test-model"
	cfg.AIMessages.Characters = []config.AICharacter{{
		ID: "jake", Label: "Jake", VoiceID: "voice-id", DefaultDelivery: "neutral",
		Images: []config.AIImage{{ID: "idle", CommandID: command.ID, Description: "Idle portrait"}},
	}}
	cfg.AIMessages.Commands = []config.AICommand{{Trigger: "askjake", CharacterID: "jake", Enabled: true}}
	require.NoError(t, source.SaveProfile(*cfg, false))
	count, err := packimport.ExportCharacters(pack, paths)
	require.NoError(t, err)
	require.Equal(t, 1, count)
	assertPortableSettings(t, packDir)
	exported, err := packimport.LoadPackDir(packDir)
	require.NoError(t, err)
	return exported
}

func assertPortableSettings(t *testing.T, dir string) {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(dir, "characters.json"))
	require.NoError(t, err)
	var manifest struct {
		Settings map[string]json.RawMessage `json:"ai_messages"`
	}
	require.NoError(t, json.Unmarshal(data, &manifest))
	require.Contains(t, manifest.Settings, "characters")
	require.NotContains(t, manifest.Settings, "moderation")
	require.NotContains(t, manifest.Settings, "dialogue")
	require.NotContains(t, string(data), "private operator instructions")
}

func openPackTestStore(t *testing.T, path string) *store.Store {
	t.Helper()
	db, err := store.Open(path, store.OpenOptions{})
	require.NoError(t, err)
	t.Cleanup(func() { require.NoError(t, db.Close()) })
	return db
}
