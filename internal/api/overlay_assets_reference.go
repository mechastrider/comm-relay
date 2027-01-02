package api

import (
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

func overlayAssetReferenced(name string, cfg config.Config, viewerStore *store.Store) (bool, error) {
	if name == "" {
		return false, nil
	}

	for _, e := range cfg.AIMessages.Episodes {
		for _, sc := range e.Scenes {
			for _, q := range sc.Cues {
				if q.Audio == name {
					return true, nil
				}
			}
		}
	}
	for _, ch := range cfg.AIMessages.Characters {
		for _, im := range ch.Images {
			if im.Asset == name {
				return true, nil
			}
		}
	}

	for _, preset := range cfg.Overlay.Presets {
		if preset.Style.PanelImage == name {
			return true, nil
		}
	}

	if viewerStore == nil {
		return false, nil
	}

	achievements, err := viewerStore.ListAchievements()
	if err != nil {
		return false, err
	}
	for _, a := range achievements {
		if a.IconAsset == name {
			return true, nil
		}
	}
	commands, err := viewerStore.ListCommands()
	if err != nil {
		return false, errors.Errorf("list commands for overlay asset reference: %w", err)
	}
	for _, cmd := range commands {
		if cmd.ImageAsset == name || cmd.SoundFile == name {
			return true, nil
		}
	}

	awards, err := viewerStore.ListAwards()
	if err != nil {
		return false, errors.Errorf("list awards for overlay asset reference: %w", err)
	}
	for _, award := range awards {
		if award.ImageAsset == name || award.SoundFile == name {
			return true, nil
		}
	}

	greetings, err := viewerStore.ListGreetings()
	if err != nil {
		return false, errors.Errorf("list greetings for overlay asset reference: %w", err)
	}
	for _, greeting := range greetings {
		if greeting.ImageAsset == name || greeting.SoundFile == name {
			return true, nil
		}
	}

	inUse, err := viewerStore.OverlayAssetFilenameInUse(name)
	if err != nil {
		return false, errors.Errorf("check viewer portrait asset reference: %w", err)
	}
	if inUse {
		return true, nil
	}

	return false, nil
}
