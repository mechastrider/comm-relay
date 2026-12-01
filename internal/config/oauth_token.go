package config

import (
	"github.com/muonsoft/errors"
	"golang.org/x/oauth2"

	"github.com/mechastrider/comm-relay/internal/credentials"
)

// ErrTokenPending means the provider issued a credential that still needs durable storage.
var ErrTokenPending = errors.New("YouTube token is in memory; unlock storage and retry before closing, or reconnect YouTube")

// AcceptYouTubeToken keeps an issued rotation in memory even if storage is
// unavailable. Profile transactions never compensate an issued rotation.
func (s *Store) AcceptYouTubeToken(expected YouTubeOAuth, token *oauth2.Token) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	o := &s.cfg.YouTube.OAuth
	if o.ClientID != expected.ClientID || o.ClientSecret != expected.ClientSecret || o.RefreshToken != expected.RefreshToken {
		return errors.New("YouTube authorization changed; reconnect the token source")
	}
	o.AccessToken, o.TokenType, o.Expiry = token.AccessToken, token.TokenType, token.Expiry
	if token.RefreshToken != "" && token.RefreshToken != o.RefreshToken {
		o.RefreshToken = token.RefreshToken
		s.refreshPending = true
	}
	return s.retryRefreshLocked()
}

// YouTubeTokenPending reports whether the current refresh token needs saving.
func (s *Store) YouTubeTokenPending() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.refreshPending
}

// RetryYouTubeToken retries the outstanding write without contacting Google.
func (s *Store) RetryYouTubeToken() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.retryRefreshLocked()
}
func (s *Store) retryRefreshLocked() error {
	if !s.refreshPending {
		return nil
	}
	if s.Credentials == nil || s.Credentials.Set(credentials.Refresh, s.cfg.YouTube.OAuth.RefreshToken) != nil {
		return ErrTokenPending
	}
	s.refreshPending = false
	return nil
}
