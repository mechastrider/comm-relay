// Package packlock coordinates profile ownership and concurrent repository writers.
package packlock

import (
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/muonsoft/errors"
)

// Acquire locks a canonical directory, including a not-yet-created leaf.
func Acquire(path string) (*os.File, error) {
	resolved, err := CanonicalDirectory(path)
	if err != nil {
		return nil, err
	}
	if runtime.GOOS == "windows" || runtime.GOOS == "darwin" {
		resolved = strings.ToLower(resolved)
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		return nil, err
	}
	dir := filepath.Join(cache, "comm-relay", "locks")
	if err = os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	return lockFile(filepath.Join(dir, fmt.Sprintf("%x.lock", sha256.Sum256([]byte(resolved)))), os.O_CREATE, resolved)
}

// Profile coordinates all processes accessing a profile, independently of their cache environment.
// Read-only previews of a never-opened profile have no lock file and never write there.
func Profile(dir string, preview bool) (*os.File, error) {
	flag := os.O_CREATE
	if preview {
		flag = 0
	} else if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	f, err := lockFile(filepath.Join(dir, ".comm-relay.lock"), flag, dir)
	if preview && os.IsNotExist(err) {
		return nil, nil
	}
	return f, err
}

func lockFile(path string, flags int, description string) (*os.File, error) {
	f, err := os.OpenFile(path, flags|os.O_RDWR, 0600)
	if err != nil {
		return nil, err
	}
	if err = tryLock(f); err != nil {
		_ = f.Close()
		return nil, errors.Errorf("directory is busy (%s): %w", description, err)
	}
	return f, nil
}

// CanonicalDirectory resolves a path or a missing leaf in an existing parent.
func CanonicalDirectory(path string) (string, error) {
	abs, err := filepath.Abs(path)
	if err != nil {
		return "", err
	}
	resolved, err := filepath.EvalSymlinks(abs)
	if os.IsNotExist(err) {
		parent, e := filepath.EvalSymlinks(filepath.Dir(abs))
		if e != nil {
			return "", e
		}
		resolved = filepath.Join(parent, filepath.Base(abs))
	} else if err != nil {
		return "", err
	}
	return resolved, nil
}
