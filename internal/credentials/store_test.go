package credentials

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/require"
	"github.com/zalando/go-keyring"
)

func TestExplicitEnvironmentOwnsOnlySelectedSlot(t *testing.T) {
	dir := t.TempDir()
	require.NoError(t, os.WriteFile(filepath.Join(dir, LLM), []byte("file"), 0600))
	t.Setenv("PROFILE_TEST_KEY", "")
	s, err := Headless(dir, []string{LLM + "=PROFILE_TEST_KEY"})
	require.NoError(t, err)
	_, err = s.Get(LLM)
	require.ErrorIs(t, err, ErrMissing)
	require.ErrorIs(t, s.Set(LLM, "replacement"), ErrManaged)
	require.NoError(t, s.Set(Refresh, "first"))
	require.NoError(t, s.Set(Refresh, "second"))
	reopened, err := Headless(dir, nil)
	require.NoError(t, err)
	token, err := reopened.Get(Refresh)
	require.NoError(t, err)
	require.Equal(t, "second", token)
	_, err = Headless(dir, []string{Refresh + "=TOKEN"})
	require.Error(t, err)
}
func TestDesktopKeyIsolation(t *testing.T) {
	keyring.MockInit()
	a, err := Desktop(t.TempDir())
	require.NoError(t, err)
	b, err := Desktop(t.TempDir())
	require.NoError(t, err)
	// MockInit replaces the OS adapter; the native preflight is exercised separately.
	a.native = nativeBackend{keyring.Get, keyring.Set, keyring.Delete}
	b.native = a.native
	id := a.ProviderSlot(LLM, "https://example.com/v1")
	require.NoError(t, a.Set(id, "test-key"))
	_, err = b.Get(id)
	require.ErrorIs(t, err, ErrMissing)
	_, err = a.Get(a.ProviderSlot(LLM, "https://other.example"))
	require.ErrorIs(t, err, ErrMissing)
}

func TestNativeMutationRequiresMatchingReadback(t *testing.T) {
	// A dismissed platform prompt may return nil while leaving the original intact.
	s := Store{service: "test", native: nativeBackend{
		get: func(string, string) (string, error) { return "previous", nil },
		set: func(string, string, string) error { return nil }, remove: func(string, string) error { return nil },
	}}
	require.ErrorIs(t, s.Set(LLM, "replacement"), ErrUnconfirmed)
	require.ErrorIs(t, s.Set(LLM, ""), ErrUnconfirmed)
	s.native.get = func(string, string) (string, error) { return "", ErrUnavailable }
	require.ErrorIs(t, s.Set(LLM, ""), ErrUnconfirmed)
}
