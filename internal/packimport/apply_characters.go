package packimport

import (
	"os"
	"reflect"
	"strings"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

// PlannedCharacter describes how an imported character affects the profile.
type PlannedCharacter struct {
	Kind ActionKind
	ID   string
}

type characterImport struct {
	previous, next config.Config
	planned        []PlannedCharacter
	sharedSettings bool
	changed        bool
}

func planCharacters(pack *Pack, s *store.Store, existing []store.Command, opts ApplyOptions) (*characterImport, error) {
	if pack.characters == nil || opts.DurationsOnly {
		return nil, nil
	}
	cfg, err := s.LoadProfile()
	if err != nil {
		return nil, err
	}
	fresh := cfg == nil
	if fresh {
		cfg = config.Default()
		cfg.Admin.TimeLocale = pack.Pack.Locale
		if cfg.Admin.TimeLocale == "" {
			cfg.Admin.TimeLocale = config.Default().Admin.TimeLocale
		}
	}
	plan := &characterImport{previous: *cfg, next: *cfg}
	incoming := pack.characters.Settings
	next := cfg.AIMessages.Clone()
	plan.sharedSettings = fresh || opts.ReplaceAISettings
	if plan.sharedSettings {
		if incoming.KeywordRules != nil {
			next.KeywordRules = incoming.Clone().KeywordRules
		}
		next.HostID, next.Reactions = incoming.HostID, incoming.Reactions
		next.LLM, next.TTS = incoming.LLM, incoming.TTS
		incoming.Limits.KeywordAirPauseSeconds = next.Limits.KeywordAirPauseSeconds
		incoming.Limits.KeywordRequestsPerHour = next.Limits.KeywordRequestsPerHour
		next.StreamContext, next.Denylist, next.Limits = incoming.StreamContext, incoming.Denylist, incoming.Limits
	}

	positions := make(map[string]int, len(next.Characters))
	for i, ch := range next.Characters {
		positions[ch.ID] = i
	}
	oldBindings := bindingsByCharacter(next.Commands)
	newBindings := bindingsByCharacter(incoming.Commands)
	imported := make(map[string]bool, len(incoming.Characters))
	for _, ch := range incoming.Characters {
		imported[ch.ID] = true
		kind := ActionCreate
		if i, ok := positions[ch.ID]; ok {
			kind = ActionUpdate
			if ch.ChatAddress == nil {
				ch.ChatAddress = next.Characters[i].ChatAddress
			}
			if ch.ChatName == "" {
				ch.ChatName = next.Characters[i].ChatName
				if bindings := newBindings[ch.ID]; len(bindings) > 0 {
					ch.ChatName = bindings[0].Trigger
				}
			}
			if reflect.DeepEqual(next.Characters[i], ch) && reflect.DeepEqual(oldBindings[ch.ID], newBindings[ch.ID]) {
				kind = ActionSkip
			}
			next.Characters[i] = ch
		} else {
			next.Characters = append(next.Characters, ch)
		}
		plan.planned = append(plan.planned, PlannedCharacter{Kind: kind, ID: ch.ID})
	}

	var kept []config.AICommand
	bindings := map[string]string{}
	for _, binding := range next.Commands {
		if !imported[binding.CharacterID] {
			kept = append(kept, binding)
			bindings[strings.ToLower(binding.Trigger)] = binding.CharacterID
		}
	}
	catalogNames := projectedCommandNames(pack, existing)
	for _, binding := range incoming.Commands {
		trigger := strings.ToLower(binding.Trigger)
		if owner, ok := bindings[trigger]; ok {
			return nil, errors.Errorf("character command !%s already belongs to %q", binding.Trigger, owner)
		}
		if catalogNames[trigger] {
			return nil, errors.Errorf("character command !%s conflicts with a catalog command or alias", binding.Trigger)
		}
		kept = append(kept, binding)
	}
	for _, event := range []string{"hi", "bye", "gg"} {
		if next.Reactions[event].Enabled && catalogNames[event] {
			return nil, errors.Errorf("host reaction !%s conflicts with a catalog command or alias", event)
		}
	}
	for _, binding := range kept {
		if catalogNames[strings.ToLower(binding.Trigger)] {
			return nil, errors.Errorf("catalog command or alias !%s conflicts with a character command", binding.Trigger)
		}
	}
	next.Commands = kept
	next.SetCharacterChatNames()
	plan.next.AIMessages = next
	if err := plan.next.Validate(); err != nil {
		return nil, errors.Errorf("validate imported profile: %w", err)
	}
	plan.changed = fresh || !reflect.DeepEqual(cfg.AIMessages, next)
	return plan, nil
}

func bindingsByCharacter(commands []config.AICommand) map[string][]config.AICommand {
	bindings := map[string][]config.AICommand{}
	for _, command := range commands {
		bindings[command.CharacterID] = append(bindings[command.CharacterID], command)
	}
	return bindings
}

func projectedCommandNames(pack *Pack, existing []store.Command) map[string]bool {
	byTrigger := map[string][]string{}
	for _, cmd := range existing {
		if cmd.Action == store.CommandActionAlert {
			continue
		}
		byTrigger[cmd.Trigger] = cmd.Aliases
	}
	for _, cmd := range pack.ResolvedCommands() {
		if cmd.Action == store.CommandActionAlert {
			delete(byTrigger, cmd.Trigger)
			continue
		}
		byTrigger[cmd.Trigger] = cmd.Aliases
	}
	names := map[string]bool{}
	for trigger, aliases := range byTrigger {
		names[strings.ToLower(trigger)] = true
		for _, alias := range aliases {
			names[strings.ToLower(alias)] = true
		}
	}
	return names
}

func (plan *characterImport) apply(pack *Pack, s *store.Store, assetsDir string) error {
	root, err := os.OpenRoot(pack.Dir())
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	installed := map[string]bool{}
	for _, ch := range pack.characters.Settings.Characters {
		for _, portrait := range ch.Images {
			if installed[portrait.Asset] {
				continue
			}
			data, err := readPackPortrait(root, portrait.Asset)
			if err != nil {
				return err
			}
			if err := installPortrait(assetsDir, portrait.Asset, data); err != nil {
				return err
			}
			installed[portrait.Asset] = true
		}
	}
	if !plan.changed {
		return nil
	}
	return s.UpdateProfile(plan.previous, plan.next, nil)
}
