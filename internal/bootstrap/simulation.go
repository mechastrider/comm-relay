package bootstrap

import (
	"os"
	"path/filepath"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
	"github.com/mechastrider/comm-relay/internal/store"
)

func refreshSimulation(db *store.Store, opts Options) error {
	path, err := store.DBPath(opts.simulationSource)
	if err != nil {
		return err
	}
	initialized, err := store.HasProfileSettings(path)
	if err != nil {
		return err
	}
	if initialized {
		return db.RefreshSimulationContent(path)
	}
	// A first launch can have only a legacy config or no parent settings.
	cfg := config.Default()
	if _, err = os.Stat(opts.simulationSource); err == nil {
		cfg, err = config.ReadReleaseConfig(opts.simulationSource)
		if err != nil {
			return err
		}
	} else if !os.IsNotExist(err) {
		return err
	}
	if _, err = db.LoadProfile(); err != nil {
		return err
	}
	return db.SaveProfile(*cfg, false)
}

func copySimulationMedia(db *store.Store, cfg *config.Config, opts Options) error {
	names, err := db.CatalogMedia()
	if err != nil {
		return err
	}
	for _, preset := range cfg.Overlay.Presets {
		names = append(names, preset.Style.PanelImage)
	}
	for _, character := range cfg.AIMessages.Characters {
		for _, image := range character.Images {
			names = append(names, image.Asset)
		}
	}
	src := overlayassets.DirForConfig(opts.simulationSource)
	dst := overlayassets.DirForConfig(opts.ConfigPath)
	if err := os.MkdirAll(dst, 0700); err != nil {
		return err
	}
	for _, name := range names {
		if !config.ValidOverlayAssetName(name) {
			continue
		}
		path := filepath.Join(src, name)
		info, err := os.Lstat(path)
		if os.IsNotExist(err) {
			continue
		}
		if err != nil {
			return err
		}
		if !info.Mode().IsRegular() {
			continue
		}
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		if err = os.WriteFile(filepath.Join(dst, name), data, 0600); err != nil {
			return errors.Errorf("copy simulation media %s: %w", name, err)
		}
	}
	return nil
}
