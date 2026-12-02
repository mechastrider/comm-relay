package bootstrap

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/credentials"
)

// TestNativeCredentialLifecycle is opt-in because OS stores may require user interaction.
func TestNativeCredentialLifecycle(t *testing.T) {
	if os.Getenv("COMM_RELAY_TEST_NATIVE_KEYRING") != "1" {
		t.Skip("requires an isolated native credential session")
	}
	opts := Options{ConfigPath: filepath.Join(t.TempDir(), "config.json"), Desktop: true}
	db, c, err := openProfile(opts)
	require.NoError(t, err)
	record := c.Credentials.ProviderSlot(credentials.LLM, "https://example.com/v1")
	vault := c.Credentials
	t.Cleanup(func() { require.NoError(t, vault.Set(record, "")) })
	require.NoError(t, c.Credentials.Set(record, "test-only-first"))
	require.NoError(t, c.Credentials.Set(record, "test-only-second"))
	if runtime.GOOS == "windows" {
		require.ErrorIs(t, c.Credentials.Set(record, strings.Repeat("x", 2561)), credentials.ErrTooLarge)
	}
	require.NoError(t, db.Close())
	db, c, err = openProfile(opts)
	require.NoError(t, err)
	defer func() { _ = db.Close() }()
	got, err := c.Credentials.Get(record)
	require.NoError(t, err)
	require.Equal(t, "test-only-second", got)
	other, err := credentials.Desktop(t.TempDir())
	require.NoError(t, err)
	_, err = other.Get(record)
	require.ErrorIs(t, err, credentials.ErrMissing)
	require.NoError(t, c.Credentials.Set(record, ""))
	_, err = c.Credentials.Get(record)
	require.ErrorIs(t, err, credentials.ErrMissing)
}

// TestLockedNativeProfile expects an explicitly locked private Secret Service session.
func TestLockedNativeProfile(t *testing.T) {
	if os.Getenv("COMM_RELAY_TEST_LOCKED_KEYRING") != "1" {
		t.Skip("requires a locked test-only native credential collection")
	}
	db, c, err := openProfile(Options{Desktop: true, ConfigPath: filepath.Join(t.TempDir(), "config.json")})
	require.NoError(t, err)
	defer func() { _ = db.Close() }()
	_, err = c.Credentials.Get(credentials.Client)
	require.ErrorIs(t, err, credentials.ErrUnavailable)
	require.NotZero(t, c.Snapshot().ServerPort)
}
