package config

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/require"
	"golang.org/x/oauth2"

	"github.com/mechastrider/comm-relay/internal/credentials"
)

func TestRotationSurvivesUnavailableStorageAndRetriesWithoutProfileWrite(t *testing.T) {
	cfg := Default()
	expected := YouTubeOAuth{ClientID: "client", ClientSecret: "test", RefreshToken: "previous"}
	cfg.YouTube.OAuth = expected
	s, err := NewProfileStore("unused", cfg, func(Config, Config) error { t.Fatal("rotation entered profile transaction"); return nil })
	require.NoError(t, err)
	dir := filepath.Join(t.TempDir(), "service")
	s.Credentials, err = credentials.Headless(dir, nil)
	require.NoError(t, err)
	require.ErrorIs(t, s.AcceptYouTubeToken(expected, &oauth2.Token{AccessToken: "access", RefreshToken: "rotated"}), ErrTokenPending)
	require.True(t, s.YouTubeTokenPending())
	require.NoError(t, os.Mkdir(dir, 0700))
	require.NoError(t, os.WriteFile(filepath.Join(dir, credentials.Refresh), []byte("previous"), 0600))
	_, err = s.RefreshConnectionCredential(credentials.Refresh)
	require.ErrorIs(t, err, ErrTokenPending)
	require.Equal(t, "rotated", s.Snapshot().YouTube.OAuth.RefreshToken)
	require.Error(t, s.AcceptYouTubeToken(expected, &oauth2.Token{RefreshToken: "stale"}))
	require.NoError(t, s.RetryYouTubeToken())
	require.False(t, s.YouTubeTokenPending())
	saved, err := s.Credentials.Get(credentials.Refresh)
	require.NoError(t, err)
	require.Equal(t, "rotated", saved)
}
