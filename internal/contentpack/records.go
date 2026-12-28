// Package contentpack transfers operator-owned content between a profile and a Git directory.
package contentpack

import (
	"encoding/json"
	"maps"
	"slices"
	"strings"

	"github.com/mechastrider/comm-relay/internal/aimessage"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

var sections = []string{"awards", "commands", "greetings", "characters", "host", "levels", "achievements", "dictionaries", "articles", "episodes"}

type key struct{ Section, ID string }

func (k key) String() string { return k.Section + "/" + k.ID }

type records map[key]any
type command struct {
	ID              string            `json:"id"`
	Action          string            `json:"action"`
	Trigger         string            `json:"trigger"`
	Aliases         []string          `json:"aliases"`
	Enabled         bool              `json:"enabled"`
	CooldownSeconds int               `json:"cooldown_seconds"`
	Points          *int              `json:"points"`
	AwardID         string            `json:"award_id"`
	SplashTemplate  string            `json:"splash_template"`
	Sound           string            `json:"sound"`
	DurationMs      int               `json:"duration_ms"`
	DensityPct      *int              `json:"effect_density_pct,omitempty"`
	PhraseRule      *store.PhraseRule `json:"phrase_rule,omitempty"`
	ImageAsset      string            `json:"image_asset"`
	SoundFile       string            `json:"sound_file"`
	SoundVolume     int               `json:"sound_volume"`
	Layout          string            `json:"layout"`
	ImageFit        string            `json:"image_fit"`
	ImageSizePct    int               `json:"image_size_pct"`
}
type award struct {
	ID             string `json:"id"`
	Name           string `json:"name"`
	Points         int    `json:"points"`
	SplashTemplate string `json:"splash_template"`
	Sound          string `json:"sound"`
	DurationMs     int    `json:"duration_ms"`
	ImageAsset     string `json:"image_asset"`
	SoundFile      string `json:"sound_file"`
	SoundVolume    int    `json:"sound_volume"`
	Layout         string `json:"layout"`
	ImageFit       string `json:"image_fit"`
	ImageSizePct   int    `json:"image_size_pct"`
}
type greeting struct {
	ID             store.GreetingKind `json:"id"`
	Enabled        bool               `json:"enabled"`
	SplashTemplate string             `json:"splash_template"`
	Sound          string             `json:"sound"`
	DurationMs     int                `json:"duration_ms"`
	ImageAsset     string             `json:"image_asset"`
	SoundFile      string             `json:"sound_file"`
	SoundVolume    int                `json:"sound_volume"`
	Layout         string             `json:"layout"`
	ImageFit       string             `json:"image_fit"`
	ImageSizePct   int                `json:"image_size_pct"`
}
type level struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Emblem    string `json:"emblem"`
	MinXP     int    `json:"min_xp"`
	LikeQuota int    `json:"like_quota"`
	BuffQuota int    `json:"buff_quota"`
	Announce  bool   `json:"announce"`
}

type achievement struct {
	config.ReactionFilter
	IconAsset   *string                 `json:"icon_asset,omitempty"`
	ID          string                  `json:"id"`
	Name        string                  `json:"name"`
	Description string                  `json:"description"`
	Enabled     bool                    `json:"enabled"`
	Secret      bool                    `json:"secret"`
	Announce    bool                    `json:"announce"`
	Repeatable  bool                    `json:"repeatable"`
	Metric      store.ProgressionMetric `json:"metric"`
	SubjectIDs  []string                `json:"subject_ids,omitzero"`
	SubjectID   string                  `json:"subject_id,omitempty"`
	Target      int                     `json:"target"`
}
type character struct {
	config.AICharacter
	Bindings []config.AICommand `json:"bindings,omitempty"`
}
type host struct {
	KeywordRules  []config.KeywordRule         `json:"keyword_rules,omitzero"`
	HostID        string                       `json:"host_id"`
	Reactions     map[string]config.AIReaction `json:"reactions,omitempty"`
	StreamContext string                       `json:"stream_context,omitempty"`
}

func blank(section string) any {
	switch section {
	case "episodes":
		return new(config.Episode)
	case "dictionaries":
		return new(config.Dictionary)
	case "articles":
		return new(config.DictionaryArticle)
	case "awards":
		return new(award)
	case "commands":
		return new(command)
	case "greetings":
		return new(greeting)
	case "levels":
		return new(level)
	case "achievements":
		return new(achievement)
	case "characters":
		return new(character)
	case "host":
		return new(host)
	}
	return nil
}
func recordID(v any) string {
	switch x := v.(type) {
	case *config.Episode:
		return x.ID
	case *config.Dictionary:
		return x.ID
	case *config.DictionaryArticle:
		return x.ID
	case *command:
		return x.ID
	case *greeting:
		return string(x.ID)
	case *award:
		return x.ID
	case *level:
		return x.ID
	case *achievement:
		return x.ID
	case *character:
		return x.ID
	case *host:
		return "host"
	}
	return ""
}
func dependencies(v any) []key {
	switch x := v.(type) {
	case *config.Episode:
		var deps []key
		for _, sc := range x.Scenes {
			for _, id := range slices.Sorted(maps.Keys(sc.Cast)) {
				deps = append(deps, key{"characters", id})
			}
		}
		return deps
	case *config.DictionaryArticle:
		return []key{{"dictionaries", x.DictionaryID}}
	case *host:
		var deps []key
		for _, rule := range x.KeywordRules {
			if rule.CharacterID != "" {
				k := key{"characters", rule.CharacterID}
				if !slices.Contains(deps, k) {
					deps = append(deps, k)
				}
			}
		}
		if x.HostID != "" {
			deps = append(deps, key{"characters", x.HostID})
		}
		return deps
	case *achievement:
		switch x.Metric {
		case store.ProgressionMetricAchievementAll:
			var deps []key
			for _, id := range x.SubjectIDs {
				deps = append(deps, key{"achievements", id})
			}
			return deps
		case store.ProgressionMetricAIResponseCount:
			var deps []key
			if x.CharacterID != "" {
				deps = append(deps, key{"characters", x.CharacterID})
			}
			if x.RuleID != "" {
				deps = append(deps, key{"host", "host"})
			}
			return deps
		case store.ProgressionMetricCharacterReplyCount:
			if x.SubjectIDs != nil {
				deps := make([]key, 0, len(x.SubjectIDs))
				for _, id := range x.SubjectIDs {
					deps = append(deps, key{"characters", id})
				}
				return deps
			}
			if x.SubjectID != "" {
				return []key{{"characters", x.SubjectID}}
			}
		case store.ProgressionMetricAwardCount:
			return []key{{"awards", x.SubjectID}}
		case store.ProgressionMetricCommandCount:
			return []key{{"commands", x.SubjectID}}
		}
	case *command:
		if x.AwardID != "" {
			return []key{{"awards", x.AwardID}}
		}
	}
	return nil
}
func readProfile(db *store.Store, cfg config.Config) (records, error) {
	rows := records{}
	for _, e := range cfg.AIMessages.Episodes {
		rows[key{"episodes", e.ID}] = &e
	}
	for _, d := range cfg.AIMessages.Dictionaries {
		rows[key{"dictionaries", d.ID}] = &d
	}
	for _, a := range cfg.AIMessages.Articles {
		rows[key{"articles", a.ID}] = &a
	}
	awards, err := db.ListAwards()
	if err != nil {
		return nil, err
	}
	for _, a := range awards {
		x := award(a)
		rows[key{"awards", x.ID}] = &x
	}
	commands, err := db.ListCommands()
	if err != nil {
		return nil, err
	}
	for _, c := range commands {
		x := command(c)
		rows[key{"commands", x.ID}] = &x
	}
	greetings, err := db.ListGreetings()
	if err != nil {
		return nil, err
	}
	for _, g := range greetings {
		x := greeting(g)
		rows[key{"greetings", string(x.ID)}] = &x
	}
	levels, err := db.ListProgressionLevels()
	if err != nil {
		return nil, err
	}
	for _, l := range levels {
		rows[key{"levels", l.ID}] = &level{l.ID, l.Title, l.Emblem, l.MinXP, l.LikeQuota, l.BuffQuota, l.Announce}
	}
	achievements, err := db.ListAchievements()
	if err != nil {
		return nil, err
	}
	for _, a := range achievements {
		r := a.Revision
		rows[key{"achievements", a.ID}] = &achievement{r.ReactionFilter, &a.IconAsset, a.ID, a.Name, a.Description, a.Enabled, a.Secret, a.Announce, r.Repeatable, r.Metric, r.SubjectIDs, r.SubjectID, r.Target}
	}
	ai := cfg.AIMessages
	for _, c := range ai.Characters {
		x := &character{AICharacter: c}
		for _, b := range ai.Commands {
			if b.CharacterID == c.ID {
				x.Bindings = append(x.Bindings, b)
			}
		}
		for i, im := range x.Images {
			if im.CommandID != "" {
				cmd, ok := rows[key{"commands", im.CommandID}].(*command)
				if !ok || cmd.Action != store.CommandActionAlert {
					continue
				}
				x.Images[i].Asset = cmd.ImageAsset
				x.Images[i].CommandID = ""
				x.Images[i].Style = config.AIImageStyle{Layout: cmd.Layout, ImageFit: cmd.ImageFit, ImageSizePct: cmd.ImageSizePct, SoundVolume: cmd.SoundVolume}
			}
		}
		rows[key{"characters", c.ID}] = x
	}
	rows[key{"host", "host"}] = &host{HostID: ai.HostID, Reactions: ai.Reactions, StreamContext: ai.StreamContext, KeywordRules: slices.Clone(ai.KeywordRules)}
	return rows, nil
}
func persist(db *store.Store, cfg *config.Store, v any, exists bool) error {
	switch x := v.(type) {
	case *command:
		for _, name := range append([]string{x.Trigger}, x.Aliases...) {
			if aimessage.IsSpeechTrigger(name) {
				return errors.Errorf("speech uses !%s", name)
			}
		}
		if err := checkTriggers(cfg.Snapshot().AIMessages, store.Command(*x)); err != nil {
			return err
		}
		if exists {
			_, err := db.UpdateCommand(store.UpdateCommandInput(*x))
			return err
		}
		_, err := db.CreateCommand(store.CreateCommandInput(*x))
		return err
	case *award:
		if exists {
			_, err := db.UpdateAward(store.UpdateAwardInput(*x))
			return err
		}
		_, err := db.CreateAward(store.CreateAwardInput(*x))
		return err
	case *greeting:
		_, err := db.UpdateGreeting(store.Greeting(*x))
		return err
	case *level:
		input := store.CreateProgressionLevelInput{ID: x.ID, Title: x.Title, Emblem: x.Emblem, MinXP: x.MinXP, LikeQuota: x.LikeQuota, BuffQuota: x.BuffQuota, Announce: x.Announce}
		if exists {
			_, err := db.UpdateProgressionLevel(input)
			return err
		}
		_, err := db.CreateProgressionLevel(input)
		return err
	case *achievement:
		return persistAchievement(db, cfg.Snapshot().AIMessages, x, exists)
	}
	var ai *config.AIMessages
	err := cfg.Mutate(func(c *config.Config) error {
		ai = &c.AIMessages
		switch x := v.(type) {
		case *config.Episode:
			i := slices.IndexFunc(ai.Episodes, func(e config.Episode) bool { return e.ID == x.ID })
			if i < 0 {
				ai.Episodes = append(ai.Episodes, *x)
			} else {
				ai.Episodes[i] = *x
			}
		case *config.Dictionary:
			i := slices.IndexFunc(ai.Dictionaries, func(d config.Dictionary) bool { return d.ID == x.ID })
			if i < 0 {
				ai.Dictionaries = append(ai.Dictionaries, *x)
			} else {
				ai.Dictionaries[i] = *x
			}
		case *config.DictionaryArticle:
			i := slices.IndexFunc(ai.Articles, func(a config.DictionaryArticle) bool { return a.ID == x.ID })
			if i < 0 {
				ai.Articles = append(ai.Articles, *x)
			} else {
				ai.Articles[i] = *x
			}
		case *host:
			if x.KeywordRules != nil {
				ai.KeywordRules = slices.Clone(x.KeywordRules)
			}
			ai.HostID, ai.Reactions, ai.StreamContext = x.HostID, x.Reactions, x.StreamContext
		case *character:
			for _, b := range x.Bindings {
				if b.CharacterID != x.ID {
					return errors.Errorf("binding references another character")
				}
				if strings.EqualFold(b.Trigger, "say") && !slices.Contains(ai.Commands, b) {
					return errors.Errorf("reserved trigger: say")
				}
			}
			for _, im := range x.Images {
				if im.CommandID != "" || im.Asset == "" {
					return errors.Errorf("character portrait requires a portable image")
				}
			}
			i := slices.IndexFunc(ai.Characters, func(c config.AICharacter) bool { return c.ID == x.ID })
			if i < 0 {
				ai.Characters = append(ai.Characters, x.AICharacter)
			} else {
				next := x.AICharacter
				if next.ChatAddress == nil {
					next.ChatAddress = ai.Characters[i].ChatAddress
				}
				if next.ChatName == "" {
					next.ChatName = ai.Characters[i].ChatName
				}
				if next.External == nil {
					next.External = ai.Characters[i].External
				}
				ai.Characters[i] = next
			}
			ai.Commands = slices.DeleteFunc(ai.Commands, func(b config.AICommand) bool { return b.CharacterID == x.ID })
			ai.Commands = append(ai.Commands, x.Bindings...)
		}
		commands, err := db.ListCommands()
		if err != nil {
			return err
		}
		for _, cmd := range commands {
			if cmd.Action != store.CommandActionAlert {
				if err := checkTriggers(*ai, cmd); err != nil {
					return err
				}
			}
		}
		return nil
	})
	fields := config.ValidationFields(err)
	const keywordRules = "ai_messages.keyword_rules"
	if fields[keywordRules] != "" {
		details := ai.KeywordRuleErrors(ai.KeywordRules)
		if len(details) > 0 {
			delete(fields, keywordRules)
			maps.Copy(fields, details)
		}
	}
	return err
}
func checkTriggers(ai config.AIMessages, c store.Command) error {
	for _, n := range append([]string{c.Trigger}, c.Aliases...) {
		if ai.Reactions[strings.ToLower(n)].Enabled {
			return errors.Errorf("host uses !%s", n)
		}
		for _, b := range ai.Commands {
			if strings.EqualFold(b.Trigger, n) {
				return errors.Errorf("character %s uses !%s", b.CharacterID, n)
			}
		}
	}
	return nil
}
func bytesOf(v any) []byte { b, _ := json.MarshalIndent(v, "", "  "); return append(b, '\n') }

func persistAchievement(db *store.Store, ai config.AIMessages, x *achievement, exists bool) error {
	change, err := prepareAchievement(db, ai, x, exists)
	if err != nil {
		return err
	}
	return db.SaveAchievements([]store.AchievementChange{change})
}

func prepareAchievement(db *store.Store, ai config.AIMessages, x *achievement, exists bool) (store.AchievementChange, error) {
	if err := x.ValidateCatalog(ai); err != nil {
		return store.AchievementChange{}, err
	}
	input := store.CreateAchievementInput{ReactionFilter: x.ReactionFilter, IconAsset: x.IconAsset, ID: x.ID, Name: x.Name, Description: x.Description, Enabled: x.Enabled, Secret: x.Secret, Announce: x.Announce, Repeatable: x.Repeatable, Metric: x.Metric, SubjectIDs: x.SubjectIDs, SubjectID: x.SubjectID, Target: x.Target}
	if x.SubjectID != "" {
		switch x.Metric {
		case store.ProgressionMetricCharacterReplyCount:
			for _, ch := range ai.Characters {
				if ch.ID == x.SubjectID {
					input.SubjectLabel = ch.Label
					break
				}
			}
		case store.ProgressionMetricAwardCount:
			a, err := db.GetAward(x.SubjectID)
			if err != nil {
				return store.AchievementChange{}, err
			}
			input.SubjectLabel = a.Name
		case store.ProgressionMetricCommandCount:
			c, err := db.GetCommand(x.SubjectID)
			if err != nil {
				return store.AchievementChange{}, err
			}
			input.SubjectLabel = c.Trigger
		}
	}
	return store.AchievementChange{Input: input, Create: !exists}, nil
}
