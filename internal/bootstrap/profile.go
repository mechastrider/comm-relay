package bootstrap

import (
	"context"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/credentials"
	"github.com/mechastrider/comm-relay/internal/store"
)

func openProfile(opts Options) (*store.Store, *config.Store, error) {
	dir := filepath.Dir(opts.ConfigPath)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, nil, err
	}
	var vault *credentials.Store
	var err error
	if opts.Desktop {
		vault, err = credentials.Desktop(dir)
	} else {
		if opts.SecretsDir != "" {
			profilePath, e := filepath.EvalSymlinks(dir)
			if e != nil {
				return nil, nil, e
			}
			secretPath, e := filepath.EvalSymlinks(opts.SecretsDir)
			if e != nil {
				return nil, nil, e
			}
			profilePath, e = filepath.Abs(profilePath)
			if e != nil {
				return nil, nil, e
			}
			secretPath, e = filepath.Abs(secretPath)
			if e != nil {
				return nil, nil, e
			}
			rel, e := filepath.Rel(profilePath, secretPath)
			if e == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(os.PathSeparator)) {
				return nil, nil, errors.New("secrets directory must be outside the data directory")
			}
		}
		vault, err = credentials.Headless(opts.SecretsDir, opts.SecretEnv)
	}
	if err != nil {
		return nil, nil, err
	}
	dbPath, err := store.DBPath(opts.ConfigPath)
	if err != nil {
		return nil, nil, err
	}
	initialized, err := store.HasProfileSettings(dbPath)
	if err != nil {
		return nil, nil, err
	}
	_, statErr := os.Stat(opts.ConfigPath)
	exists := statErr == nil
	if statErr != nil && !os.IsNotExist(statErr) {
		return nil, nil, statErr
	}
	legacy := config.Default()

	if !initialized && exists {
		legacy, err = config.ReadReleaseConfig(opts.ConfigPath)
		if err != nil {
			return nil, nil, errors.Errorf("read legacy configuration %s: %w", opts.ConfigPath, err)
		}
	}
	db, err := store.Open(dbPath, store.OpenOptions{TimeLocale: legacy.Admin.TimeLocale, BackupProfile: true})
	if err != nil {
		return nil, nil, err
	}
	ok := false
	defer func() {
		if !ok {
			_ = db.Close()
		}
	}()
	if opts.simulationSource != "" {
		if err = db.PrepareSimulation(initialized); err != nil {
			return nil, nil, err
		}
		if err = refreshSimulation(db, opts); err != nil {
			return nil, nil, errors.Errorf("refresh simulation: %w", err)
		}
	}
	cfg, err := db.LoadProfile()
	if err != nil {
		return nil, nil, err
	}
	if cfg == nil {
		cfg = legacy
		if err = db.SaveProfile(*cfg, exists); err != nil {
			return nil, nil, err
		}
	}
	if opts.simulationSource != "" {
		if err = copySimulationMedia(db, cfg, opts); err != nil {
			return nil, nil, err
		}
	}
	archive := ""
	pending, err := db.ArchivePending()
	if err != nil {
		return nil, nil, err
	}
	if pending && exists {
		target := filepath.Join(dir, "config.pre-migration.json")
		for i := 1; ; i++ {
			_, e := os.Lstat(target)
			if os.IsNotExist(e) {
				break
			}
			if e != nil {
				return nil, nil, e
			}
			target = filepath.Join(dir, "config.pre-migration."+strconv.Itoa(i)+".json")
		}
		if err = os.Rename(opts.ConfigPath, target); err != nil {
			return nil, nil, err
		}
		archive = target
		clog.Info(context.Background(), "legacy configuration archived; archive may contain credentials", slog.String("path", target))
	}
	if pending {
		if err = db.FinishArchive(); err != nil {
			return nil, nil, err
		}
	}
	for slot, ptr := range secretFields(cfg) {
		value, e := vault.Get(slot)
		if e == nil {
			*ptr = value
		} else if !errors.Is(e, credentials.ErrMissing) {
			clog.Warn(context.Background(), "credential storage unavailable", slog.String("credential", slot))
		}
	}
	settings, err := config.NewProfileStore(opts.ConfigPath, cfg, func(previous, next config.Config) error {
		return persistProfileChange(db, vault, previous, next)
	})
	if err != nil {
		return nil, nil, err
	}
	settings.Credentials = vault
	settings.LegacyArchive = archive
	ok = true
	return db, settings, nil
}
func secretFields(cfg *config.Config) map[string]*string {
	return map[string]*string{credentials.Proxy: &cfg.Network.SOCKS5.Password, credentials.Client: &cfg.YouTube.OAuth.ClientSecret, credentials.Refresh: &cfg.YouTube.OAuth.RefreshToken}
}

func persistProfileChange(db *store.Store, vault *credentials.Store, previous, next config.Config) (failure error) {
	old, updated := secretFields(&previous), secretFields(&next)
	var written []string
	defer func() {
		if failure == nil {
			return
		}
		for i := len(written) - 1; i >= 0; i-- {
			slot := written[i]
			if err := vault.Set(slot, *old[slot]); err != nil {
				failure = errors.Errorf("credential rollback failed for %s: %w", slot, failure)
			}
		}
	}()
	return db.UpdateProfile(previous, next, func() error {
		for _, slot := range []string{credentials.Client, credentials.Proxy, credentials.Refresh} {
			if *old[slot] == *updated[slot] {
				continue
			}
			if slot != credentials.Refresh && vault.Source(slot) != "desktop" {
				return credentials.ErrManaged
			}
			if err := vault.Set(slot, *updated[slot]); err != nil {
				return err
			}
			written = append(written, slot)
		}
		return nil
	})
}
