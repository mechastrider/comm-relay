package packimport

import (
	"fmt"
	"os"
	"regexp"
	"strings"

	"github.com/mechastrider/comm-relay/internal/overlayassets"
	"github.com/mechastrider/comm-relay/internal/store"
)

var commandTriggerPattern = regexp.MustCompile(`^[a-z0-9_]{1,32}$`)

var allowedSounds = map[string]bool{
	"":      true,
	"chime": true,
	"ping":  true,
	"soft":  true,
	"alert": true,
}

// ValidatePack checks pack metadata, command fields, and referenced image files.
func ValidatePack(pack *Pack) error {
	if pack == nil {
		return fmt.Errorf("pack is nil")
	}
	if err := validateSchema(pack); err != nil {
		return err
	}

	for i, cmd := range pack.ResolvedCommands() {
		if err := validateResolvedCommand(i, cmd); err != nil {
			return err
		}
	}

	for i, greeting := range pack.ResolvedGreetings() {
		if err := validateResolvedGreeting(i, greeting); err != nil {
			return err
		}
	}

	return validateCharacterPack(pack)
}

func validateResolvedGreeting(index int, greeting ResolvedGreeting) error {
	prefix := fmt.Sprintf("greetings[%d]", index)

	if strings.TrimSpace(greeting.ID) == "" {
		return fmt.Errorf("%s: id is required after defaults merge", prefix)
	}
	if greeting.SplashTemplate == "" {
		return fmt.Errorf("%s: splash is required", prefix)
	}
	if !allowedSounds[greeting.Sound] {
		return fmt.Errorf("%s: invalid sound %q", prefix, greeting.Sound)
	}
	if greeting.AudioPath != "" && strings.TrimSpace(greeting.SoundFile) != "" {
		return fmt.Errorf("%s: audio and sound_file cannot both be set", prefix)
	}
	if greeting.ImagePath != "" {
		if _, err := os.Stat(greeting.ImagePath); err != nil {
			return fmt.Errorf("%s: image file: %w", prefix, err)
		}
	}
	if greeting.AudioPath != "" {
		data, err := os.ReadFile(greeting.AudioPath)
		if err != nil {
			return fmt.Errorf("%s: audio file: %w", prefix, err)
		}
		if err := overlayassets.ValidateAlertSoundDuration(data); err != nil {
			return fmt.Errorf("%s: audio file: %w", prefix, err)
		}
	}
	if msg := store.ValidateCatalogLayoutField(greeting.Layout); msg != "" {
		return fmt.Errorf("%s: %s", prefix, msg)
	}
	if msg := store.ValidateCatalogImageFitField(greeting.ImageFit); msg != "" {
		return fmt.Errorf("%s: %s", prefix, msg)
	}
	if msg := store.ValidateCatalogSoundVolumeField(greeting.SoundVolume); msg != "" {
		return fmt.Errorf("%s: %s", prefix, msg)
	}
	if msg := store.ValidateCatalogImageSizePctField(greeting.ImageSizePct); msg != "" {
		return fmt.Errorf("%s: %s", prefix, msg)
	}

	return nil
}

func validateResolvedCommand(index int, cmd ResolvedCommand) error {
	prefix := fmt.Sprintf("commands[%d]", index)

	if err := validateTrigger(cmd.Trigger); err != nil {
		return fmt.Errorf("%s: %w", prefix, err)
	}
	if err := validateResolvedAliases(prefix, cmd.Trigger, cmd.Aliases); err != nil {
		return err
	}
	if strings.TrimSpace(cmd.ID) == "" {
		return fmt.Errorf("%s: id is required after defaults merge", prefix)
	}

	action, err := normalizeAction(cmd.Action)
	if err != nil {
		return fmt.Errorf("%s: %w", prefix, err)
	}

	if err := cmd.PhraseRule.Validate(action); err != nil {
		return err
	}
	if cmd.DensityPct != nil && (!store.IsScreenEffect(action) || *cmd.DensityPct < 10 || *cmd.DensityPct > 300) {
		return fmt.Errorf("%s: effect_density_pct must be between 10 and 300 for screen effects", prefix)
	}
	if action == store.CommandActionAlert {
		if cmd.SplashTemplate == "" {
			return fmt.Errorf("%s: splash is required for alert commands", prefix)
		}
		if !allowedSounds[cmd.Sound] {
			return fmt.Errorf("%s: invalid sound %q", prefix, cmd.Sound)
		}
		if cmd.CooldownSeconds < 0 {
			return fmt.Errorf("%s: cooldown_seconds must be non-negative", prefix)
		}
		if cmd.ImagePath == "" {
			return fmt.Errorf("%s: image is required for alert commands", prefix)
		}
		if _, err := os.Stat(cmd.ImagePath); err != nil {
			return fmt.Errorf("%s: image file: %w", prefix, err)
		}
		if cmd.AudioPath != "" && strings.TrimSpace(cmd.SoundFile) != "" {
			return fmt.Errorf("%s: audio and sound_file cannot both be set", prefix)
		}
		if cmd.AudioPath != "" {
			data, err := os.ReadFile(cmd.AudioPath)
			if err != nil {
				return fmt.Errorf("%s: audio file: %w", prefix, err)
			}
			if err := overlayassets.ValidateAlertSoundDuration(data); err != nil {
				return fmt.Errorf("%s: audio file: %w", prefix, err)
			}
		}
	}

	if msg := store.ValidateCatalogLayoutField(cmd.Layout); msg != "" {
		return fmt.Errorf("%s: %s", prefix, msg)
	}
	if msg := store.ValidateCatalogImageFitField(cmd.ImageFit); msg != "" {
		return fmt.Errorf("%s: %s", prefix, msg)
	}
	if msg := store.ValidateCatalogSoundVolumeField(cmd.SoundVolume); msg != "" {
		return fmt.Errorf("%s: %s", prefix, msg)
	}
	if msg := store.ValidateCatalogImageSizePctField(cmd.ImageSizePct); msg != "" {
		return fmt.Errorf("%s: %s", prefix, msg)
	}

	return nil
}

func validateResolvedAliases(prefix, trigger string, aliases []string) error {
	if len(aliases) == 0 {
		return nil
	}
	if len(aliases) > 16 {
		return fmt.Errorf("%s: too many aliases", prefix)
	}
	seen := make(map[string]struct{}, len(aliases))
	normalizedTrigger := normalizePackSlug(trigger)
	for _, alias := range aliases {
		if err := validateTrigger(alias); err != nil {
			return fmt.Errorf("%s: %w", prefix, err)
		}
		if alias == normalizedTrigger {
			return fmt.Errorf("%s: alias %q must not match trigger", prefix, alias)
		}
		if _, ok := seen[alias]; ok {
			return fmt.Errorf("%s: duplicate alias %q", prefix, alias)
		}
		seen[alias] = struct{}{}
	}
	return nil
}

func validateTrigger(trigger string) error {
	if trigger == "" {
		return fmt.Errorf("trigger is required")
	}
	if strings.Contains(trigger, "!") {
		return fmt.Errorf("trigger must not contain an exclamation mark")
	}
	if strings.ContainsAny(trigger, " \t") {
		return fmt.Errorf("trigger must not contain whitespace")
	}
	if !commandTriggerPattern.MatchString(trigger) {
		return fmt.Errorf("trigger %q must match %s", trigger, commandTriggerPattern.String())
	}
	return nil
}

func normalizeAction(action string) (string, error) {
	action = strings.TrimSpace(strings.ToLower(action))
	if action == "" {
		return store.CommandActionAlert, nil
	}
	switch action {
	case store.CommandActionSnow, store.CommandActionFrost, store.CommandActionFireworks, store.CommandActionAlert, store.CommandActionShowLeaderboard:
		return action, nil
	default:
		return "", fmt.Errorf("invalid action %q", action)
	}
}
