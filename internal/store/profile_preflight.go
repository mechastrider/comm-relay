package store

import (
	"database/sql"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/muonsoft/errors"
)

// inspectProfile reads the version before opening a writable SQLite connection.
func inspectProfile(path string, backup bool) error {
	if _, err := os.Stat(path); os.IsNotExist(err) {
		return nil
	} else if err != nil {
		return err
	}
	db, err := readOnlyDatabase(path)
	if err != nil {
		return err
	}
	defer func() { _ = db.Close() }()
	version, err := currentGooseVersion(db)
	if err != nil {
		return err
	}
	if version > 28 {
		return errors.Errorf("unsupported profile schema %d in %s", version, path)
	}
	if backup && version < 28 {
		f, err := os.CreateTemp(filepath.Dir(path), "comm-relay.pre-migration-*.db")
		if err != nil {
			return err
		}
		if err = f.Close(); err != nil {
			return err
		}
		_, err = db.Exec("VACUUM INTO ?", f.Name())
		if err != nil {
			_ = os.Remove(f.Name())
			return errors.Errorf("back up profile: %w", err)
		}
	}
	return nil
}

func readOnlyDatabase(path string) (*sql.DB, error) {
	abs, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}
	uriPath := filepath.ToSlash(abs)
	if runtime.GOOS == "windows" && !strings.HasPrefix(uriPath, "/") {
		uriPath = "/" + uriPath
	}
	u := url.URL{Scheme: "file", Path: uriPath, RawQuery: "mode=ro"}
	db, err := sql.Open("sqlite", u.String())
	if err != nil {
		return nil, err
	}
	return db, nil
}

// HasProfileSettings checks import completion before opening or parsing an old config file.
func HasProfileSettings(path string) (bool, error) {
	if _, err := os.Stat(path); os.IsNotExist(err) {
		return false, nil
	} else if err != nil {
		return false, err
	}
	db, err := readOnlyDatabase(path)
	if err != nil {
		return false, err
	}
	defer func() { _ = db.Close() }()
	var ready bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM profile_settings)").Scan(&ready)
	if err != nil && isMissingTableError(err) {
		return false, nil
	}
	return ready, err
}
