// Package credentials resolves service credentials outside the operator database.
package credentials

import (
	"crypto/sha256"
	"encoding/hex"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/muonsoft/errors"
	"github.com/zalando/go-keyring"
)

// Credential slots shared by service launchers and their consumers.
const (
	LLM     = "llm-api-key"
	TTS     = "tts-api-key"
	Proxy   = "proxy-password"
	Client  = "youtube-client-secret"
	Refresh = "youtube-refresh-token"
)

// ErrMissing indicates an unconfigured slot.
var ErrMissing = errors.New("credential missing")

// ErrUnavailable indicates an inaccessible credential backend.
var ErrUnavailable = errors.New("credential storage unavailable")

// ErrTooLarge identifies an unsupported credential size for the platform.
var ErrTooLarge = keyring.ErrSetDataTooBig

// ErrManaged indicates that the process launcher owns this value.
var ErrManaged = errors.New("credential managed by process environment")

// Store resolves secrets from the selected operating mode.
type Store struct {
	service, dir string
	native       nativeBackend
	writeMu      sync.Mutex
	env          map[string]string
}

func identifier(value string) string {
	digest := sha256.Sum256([]byte(value))
	return hex.EncodeToString(digest[:])
}

// Desktop scopes OS credentials to the canonical profile location.
func Desktop(dir string) (*Store, error) {
	absolute, err := filepath.Abs(dir)
	if err != nil {
		return nil, err
	}
	path, err := filepath.EvalSymlinks(absolute)
	if err != nil {
		return nil, err
	}
	return &Store{service: "CommRelay-" + identifier(path), native: platformBackend()}, nil
}

// Headless selects file storage and explicit environment bindings.
func Headless(dir string, bindings []string) (*Store, error) {
	s := &Store{dir: dir, env: map[string]string{}}
	for _, binding := range bindings {
		slot, name, ok := strings.Cut(binding, "=")
		if !ok || name == "" || strings.ContainsAny(name, "=\x00") || s.env[slot] != "" {
			return nil, errors.New("invalid secret environment binding")
		}
		switch slot {
		case LLM, TTS, Proxy, Client:
		default:
			return nil, errors.New("unknown or non-static secret")
		}
		s.env[slot] = name
	}
	return s, nil
}

// Get retrieves a single named credential.
func (s *Store) Get(slot string) (string, error) {
	if name := s.env[slot]; name != "" {
		v := os.Getenv(name)
		if v == "" {
			return "", ErrMissing
		}
		return v, nil
	}
	if s.service != "" {
		v, err := s.native.get(s.service, slot)
		if errors.Is(err, keyring.ErrNotFound) || errors.Is(err, ErrMissing) {
			return "", ErrMissing
		}
		return v, err
	}
	if s.dir == "" {
		return "", ErrMissing
	}
	data, err := os.ReadFile(filepath.Join(s.dir, slot))
	if os.IsNotExist(err) {
		return "", ErrMissing
	}
	return strings.TrimRight(string(data), "\r\n"), err
}

// Set replaces a writable credential or removes it for an empty value.
func (s *Store) Set(slot, value string) error {
	s.writeMu.Lock()
	defer s.writeMu.Unlock()
	if err := s.write(slot, value); err != nil {
		return err
	}
	observed, err := s.Get(slot)
	if value == "" && errors.Is(err, ErrMissing) {
		return nil
	}
	if value != "" && err == nil && observed == value {
		return nil
	}
	return ErrUnconfirmed
}
func (s *Store) write(slot, value string) error {
	if s.env[slot] != "" {
		return ErrManaged
	}
	if s.service != "" {
		if value != "" {
			return s.native.set(s.service, slot, value)
		}
		err := s.native.remove(s.service, slot)
		if errors.Is(err, keyring.ErrNotFound) || errors.Is(err, ErrMissing) {
			return nil
		}
		return err
	}

	if s.dir == "" {
		return ErrUnavailable
	}
	path := filepath.Join(s.dir, slot)
	if value == "" {
		err := os.Remove(path)
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	file, err := os.CreateTemp(s.dir, ".credential-*")
	if err != nil {
		return err
	}
	defer func() { _ = os.Remove(file.Name()) }()
	if _, err = file.WriteString(value); err != nil {
		_ = file.Close()
		return err
	}
	if err = file.Close(); err != nil {
		return err
	}
	return os.Rename(file.Name(), path)
}

// Source identifies the operator-managed source without exposing its value.
func (s *Store) Source(slot string) string {
	if s.service != "" {
		return "desktop"
	}
	if s.env[slot] != "" {
		return "env"
	}
	return "file"
}

// CheckRefreshStorage tests service-directory write access before authorization.
func (s *Store) CheckRefreshStorage() error {
	if s.service != "" {
		_, err := s.Get(Refresh)
		if errors.Is(err, ErrMissing) {
			return nil
		}
		return err
	}
	if s.dir == "" {
		return ErrUnavailable
	}
	f, err := os.CreateTemp(s.dir, ".oauth-write-check-*")
	if err != nil {
		return ErrUnavailable
	}
	name := f.Name()
	if err = f.Close(); err != nil {
		_ = os.Remove(name)
		return err
	}
	return os.Remove(name)
}

// ProviderSlot isolates desktop records by endpoint, including concurrent in-flight requests.
func (s *Store) ProviderSlot(slot, endpoint string) string {
	if s.service != "" {
		return slot + "-" + identifier(endpoint)
	}
	return slot
}

// ErrUnconfirmed indicates that storage could not confirm the requested change.
var ErrUnconfirmed = errors.New("credential change could not be confirmed")

type nativeBackend struct {
	get    func(string, string) (string, error)
	set    func(string, string, string) error
	remove func(string, string) error
}
