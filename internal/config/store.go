package config

import (
	"sync"

	"github.com/mechastrider/comm-relay/internal/credentials"

	"github.com/muonsoft/errors"
)

// Store provides thread-safe access to persisted settings.
type Store struct {
	Credentials    *credentials.Store
	LegacyArchive  string
	refreshPending bool
	mu             sync.RWMutex
	path           string
	cfg            Config
	persist        func(Config, Config) error
}

// NewStore wraps an already-loaded config for runtime read/write.
func NewStore(path string, cfg *Config) (*Store, error) {
	if cfg == nil {
		return nil, errors.New("config is required")
	}
	if path == "" {
		return nil, errors.New("config path is required")
	}

	copyConfig := *cfg
	copyConfig.AIMessages = cfg.AIMessages.Clone()
	return &Store{
		path:    path,
		persist: func(_, next Config) error { return next.Save(path) },
		cfg:     copyConfig,
	}, nil
}

// Path returns the config.json path used by this store.
func (s *Store) Path() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.path
}

// Snapshot returns a copy of the current settings.
func (s *Store) Snapshot() Config {
	s.mu.RLock()
	defer s.mu.RUnlock()

	cfg := s.cfg
	cfg.Overlay.Presets = append([]OverlayPreset(nil), cfg.Overlay.Presets...)
	cfg.AIMessages = cfg.AIMessages.Clone()
	return cfg
}

// Replace validates, persists, and stores new settings under the write lock
// (same atomicity as Mutate) so concurrent Mutate callers cannot diverge disk vs memory.
func (s *Store) Replace(cfg Config) error {
	return s.Mutate(func(current *Config) error {
		*current = cfg
		return nil
	})
}

// Mutate updates settings under the store lock, then validates and persists.
func (s *Store) Mutate(fn func(*Config) error) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	cfg := s.cfg
	cfg.Overlay.Presets = append([]OverlayPreset(nil), cfg.Overlay.Presets...)
	cfg.AIMessages = cfg.AIMessages.Clone()
	if err := fn(&cfg); err != nil {
		return err
	}
	if err := cfg.Validate(); err != nil {
		return err
	}
	if err := s.persist(s.cfg, cfg); err != nil {
		return errors.Errorf("save config: %w", err)
	}

	cfg.Overlay.Presets = append([]OverlayPreset(nil), cfg.Overlay.Presets...)
	cfg.AIMessages = cfg.AIMessages.Clone()
	if cfg.YouTube.OAuth.ClientID != s.cfg.YouTube.OAuth.ClientID || cfg.YouTube.OAuth.ClientSecret != s.cfg.YouTube.OAuth.ClientSecret || cfg.YouTube.OAuth.RefreshToken != s.cfg.YouTube.OAuth.RefreshToken {
		s.refreshPending = false
	}
	s.cfg = cfg
	return nil
}

// NewProfileStore persists mutations through the SQLite profile transaction.
func NewProfileStore(path string, cfg *Config, persist func(Config, Config) error) (*Store, error) {
	s, err := NewStore(path, cfg)
	if err == nil {
		s.persist = persist
	}
	return s, err
}

// RefreshConnectionCredential re-reads service or OS storage after an operator
// unlocks it or updates a file. It never writes a value back to the source.
func (s *Store) RefreshConnectionCredential(slot string) (string, error) {
	selectField := func(c *Config) *string {
		switch slot {
		case credentials.Proxy:
			return &c.Network.SOCKS5.Password
		case credentials.Client:
			return &c.YouTube.OAuth.ClientSecret
		case credentials.Refresh:
			return &c.YouTube.OAuth.RefreshToken
		default:
			return nil
		}
	}
	s.mu.RLock()
	before := s.cfg.YouTube.OAuth.RefreshToken
	if slot == credentials.Refresh && s.refreshPending {
		s.mu.RUnlock()
		return before, ErrTokenPending
	}
	field := selectField(&s.cfg)
	var previous string
	if field != nil {
		previous = *field
	}
	s.mu.RUnlock()
	if field == nil || s.Credentials == nil {
		return "", credentials.ErrUnavailable
	}
	value, err := s.Credentials.Get(slot)
	if err != nil && !errors.Is(err, credentials.ErrMissing) {
		return "", err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	current := selectField(&s.cfg)
	if slot == credentials.Refresh && s.refreshPending {
		return *current, ErrTokenPending
	}
	if *current == previous {
		*current = value
	}
	return *current, err
}
