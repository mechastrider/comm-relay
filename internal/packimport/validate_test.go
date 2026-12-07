package packimport_test

import (
	"os"
	"path/filepath"
	"runtime"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/packimport"
)

func mw5JakePackDir(t *testing.T) string {
	t.Helper()

	_, file, _, ok := runtime.Caller(0)
	require.True(t, ok)

	candidates := []string{
		filepath.Join(filepath.Dir(file), "..", "..", "..", "comm-relay-packs", "packs", "mw5-jake"),
		filepath.Clean(`C:\apps\comm-relay-packs\packs\mw5-jake`),
	}
	for _, candidate := range candidates {
		if _, err := os.Stat(candidate); err == nil {
			return candidate
		}
	}

	t.Skip("mw5-jake pack directory not found")
	return ""
}

func TestLoadAndValidateMW5JakePack(t *testing.T) {
	packDir := mw5JakePackDir(t)

	pack, err := packimport.LoadPackDir(packDir)
	require.NoError(t, err)
	require.Equal(t, 1, pack.SchemaVersion)
	require.Equal(t, "mw5-jake", pack.Pack.Slug)
	require.NoError(t, packimport.ValidatePack(pack))
}

func TestValidatePack_WhenOnlyCharacters_ExpectValid(t *testing.T) {
	// Arrange
	pack := exportTestCharacterPack(t)
	pack.Commands = nil
	pack.Greetings = nil

	// Act
	err := packimport.ValidatePack(pack)

	// Assert
	require.NoError(t, err)
}

func TestValidatePack_WhenNoCommandsOrCharacters_ExpectError(t *testing.T) {
	for _, tc := range []struct {
		name, manifest string
	}{
		{name: "missing manifest"},
		{name: "empty catalog", manifest: `{"schema_version":1,"ai_messages":{"characters":[]}}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			// Arrange
			dir := t.TempDir()
			require.NoError(t, os.WriteFile(filepath.Join(dir, "pack.yaml"), []byte("schema_version: 1\npack:\n  slug: empty\n"), 0o600))
			if tc.manifest != "" {
				require.NoError(t, os.WriteFile(filepath.Join(dir, "characters.json"), []byte(tc.manifest), 0o600))
			}
			pack, err := packimport.LoadPackDir(dir)
			require.NoError(t, err)

			// Act
			err = packimport.ValidatePack(pack)

			// Assert
			require.ErrorContains(t, err, "at least one command, greeting or character")
		})
	}
}

func TestValidatePackRejectsDuplicateTrigger(t *testing.T) {
	pack := &packimport.Pack{
		SchemaVersion: 1,
		Pack:          packimport.PackMeta{Slug: "test"},
		Commands: []packimport.CommandSpec{
			{Trigger: "gg", Splash: "A", Image: "images/a.png"},
			{Trigger: "gg", Splash: "B", Image: "images/b.png"},
		},
	}

	err := packimport.ValidatePack(pack)
	require.Error(t, err)
	require.Contains(t, err.Error(), "duplicate trigger")
}
