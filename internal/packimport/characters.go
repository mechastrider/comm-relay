package packimport

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"image"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
	"github.com/mechastrider/comm-relay/internal/store"
)

const characterManifest = "characters.json"
const characterImages = "character-images"
const characterSchema = 1

type characterPack struct {
	SchemaVersion int               `json:"schema_version"`
	Settings      config.AIMessages `json:"ai_messages"`
}

func loadCharacterPack(pack *Pack) error {
	file, err := os.Open(filepath.Join(pack.Dir(), characterManifest))
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}
	defer func() { _ = file.Close() }()
	data, err := overlayassets.ReadLimited(file, 8<<20)
	if err != nil {
		return err
	}
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	// V1 manifests may include obsolete per-rule limits. Recognize them without
	// interpreting either value as a profile-wide budget or dispatch pause.
	var legacy struct {
		SchemaVersion int `json:"schema_version"`
		Settings      struct {
			config.AIMessages
			Limits struct {
				config.AILimits
				PerRuleInterval int `json:"keyword_interval_seconds"`
				PerRuleAttempts int `json:"keyword_attempts_per_hour"`
			} `json:"limits"`
		} `json:"ai_messages"`
	}
	defaults := config.DefaultAIMessages().Limits
	legacy.Settings.Limits.KeywordAirPauseSeconds = defaults.KeywordAirPauseSeconds
	legacy.Settings.Limits.KeywordRequestsPerHour = defaults.KeywordRequestsPerHour
	if err := decoder.Decode(&legacy); err != nil {
		return errors.Errorf("read %s: %w", characterManifest, err)
	}
	manifest := characterPack{SchemaVersion: legacy.SchemaVersion, Settings: legacy.Settings.AIMessages}
	manifest.Settings.Limits = legacy.Settings.Limits.AILimits
	if decoder.Decode(new(any)) != io.EOF {
		return errors.Errorf("%s must contain one JSON document", characterManifest)
	}
	pack.characters = &manifest
	return nil
}

func validateCharacterPack(pack *Pack) error {
	manifest := pack.characters
	if manifest == nil {
		return nil
	}
	if manifest.SchemaVersion != characterSchema {
		return errors.Errorf("unsupported character schema %d", manifest.SchemaVersion)
	}
	cfg := config.Default()
	cfg.AIMessages = manifest.Settings
	if err := cfg.Validate(); err != nil {
		return errors.Errorf("validate %s: %w", characterManifest, err)
	}

	root, err := os.OpenRoot(pack.Dir())
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	checked := map[string]bool{}
	for _, ch := range manifest.Settings.Characters {
		for _, portrait := range ch.Images {
			if portrait.CommandID != "" || !config.ValidOverlayAssetName(portrait.Asset) {
				return errors.Errorf("character %q image %q needs a portable portrait", ch.ID, portrait.ID)
			}
			if checked[portrait.Asset] {
				continue
			}
			if _, err := readPackPortrait(root, portrait.Asset); err != nil {
				return errors.Errorf("character %q image %q: %w", ch.ID, portrait.ID, err)
			}
			checked[portrait.Asset] = true
		}
	}
	return nil
}

func readPackPortrait(root *os.Root, name string) ([]byte, error) {
	data, err := readPortrait(root, filepath.Join(characterImages, name))
	if err != nil {
		return nil, err
	}
	expected, err := portraitName(data)
	if err != nil {
		return nil, err
	}
	if expected != name {
		return nil, errors.Errorf("portrait %q does not match its content", name)
	}
	return data, nil
}

func readPortrait(root *os.Root, path string) ([]byte, error) {
	file, err := root.Open(path)
	if err != nil {
		return nil, err
	}
	defer func() { _ = file.Close() }()
	return overlayassets.ReadLimited(file, overlayassets.MaxAlertImageBytes)
}

func portraitName(data []byte) (string, error) {
	if err := overlayassets.ValidateAlertImage(data); err != nil {
		return "", err
	}
	_, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("character-%x.%s", sha256.Sum256(data), format), nil
}

// ExportCharacters refreshes the portable character catalog in an existing pack.
func ExportCharacters(pack *Pack, paths ConfigPaths) (int, error) {
	source, err := store.OpenReadOnly(paths.DBPath)
	if err != nil {
		return 0, err
	}
	defer func() { _ = source.Close() }()
	cfg, err := source.LoadProfile()
	if err != nil {
		return 0, errors.Errorf("read saved profile: %w", err)
	}
	if cfg == nil || len(cfg.AIMessages.Characters) == 0 {
		return 0, errors.Errorf("profile %q has no saved characters", paths.ConfigDir)
	}
	root, err := os.OpenRoot(paths.AssetsDir)
	if err != nil {
		return 0, err
	}
	defer func() { _ = root.Close() }()

	settings := cfg.AIMessages
	settings.Paused = false
	// Operator policy and live scheduling are local, outside the v1 schema.
	settings.Moderation = config.ModerationSettings{}
	settings.Dialogue = config.DialogueSettings{}
	destination := filepath.Join(pack.Dir(), characterImages)
	for i := range settings.Characters {
		ch := &settings.Characters[i]
		for k := range ch.Images {
			if exportErr := exportPortrait(source, root, destination, &ch.Images[k]); exportErr != nil {
				return 0, errors.Errorf("character %q image %q: %w", ch.ID, ch.Images[k].ID, exportErr)
			}
		}
	}
	check := *pack
	check.characters = &characterPack{SchemaVersion: characterSchema, Settings: settings}
	if validationErr := validateCharacterPack(&check); validationErr != nil {
		return 0, validationErr
	}

	data, err := json.MarshalIndent(check.characters, "", "  ")
	if err != nil {
		return 0, err
	}
	if err := writePackFile(filepath.Join(pack.Dir(), characterManifest), append(data, '\n')); err != nil {
		return 0, err
	}
	return len(settings.Characters), nil
}

func exportPortrait(source *store.Store, root *os.Root, destination string, portrait *config.AIImage) error {
	if portrait.Asset == "" && portrait.CommandID != "" {
		cmd, err := source.GetCommand(portrait.CommandID)
		if err != nil {
			return err
		}
		if cmd.Action != store.CommandActionAlert {
			return errors.Errorf("portrait command %q does not reference an alert", portrait.CommandID)
		}
		portrait.Asset = cmd.ImageAsset
		portrait.Style = config.AIImageStyle{
			Layout: cmd.Layout, ImageFit: cmd.ImageFit,
			ImageSizePct: cmd.ImageSizePct, SoundVolume: cmd.SoundVolume,
		}
	}
	if !config.ValidOverlayAssetName(portrait.Asset) || strings.TrimSpace(portrait.Asset) != portrait.Asset {
		return errors.Errorf("invalid stored portrait name %q", portrait.Asset)
	}
	data, err := readPortrait(root, portrait.Asset)
	if err != nil {
		return err
	}
	name, err := portraitName(data)
	if err != nil {
		return err
	}
	if err := installPortrait(destination, name, data); err != nil {
		return err
	}
	portrait.Asset = name
	portrait.CommandID = ""
	return nil
}

func installPortrait(dir, name string, data []byte) error {
	path := filepath.Join(dir, name)
	existing, err := os.ReadFile(path)
	if err == nil {
		if bytes.Equal(existing, data) {
			return nil
		}
		return errors.Errorf("different portrait already exists at %s", path)
	}
	if !os.IsNotExist(err) {
		return err
	}
	return writePackFile(path, data)
}

func writePackFile(path string, data []byte) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	file, err := os.CreateTemp(dir, ".pack-*")
	if err != nil {
		return err
	}
	defer func() { _ = os.Remove(file.Name()) }()
	_, writeErr := file.Write(data)
	closeErr := file.Close()
	if err := errors.Join(writeErr, closeErr); err != nil {
		return err
	}
	return os.Rename(file.Name(), path)
}
