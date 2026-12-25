package contentpack

import (
	"path/filepath"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

// Exercise the actual catalog validators in an isolated profile. Missing external
// subjects are reported separately and can be resolved on the target profile.
func validateRecords(b *bundle, scratch string) (map[key]config.FieldErrors, error) {
	path := filepath.Join(scratch, "validate.db")
	db, err := store.Open(path, store.OpenOptions{TimeLocale: b.manifest.Pack.Locale})
	if err != nil {
		return nil, err
	}
	defer func() { _ = db.Close() }()
	cfg, err := OfflineConfig(db, path)
	if err != nil {
		return nil, err
	}
	current, err := readProfile(db, cfg.Snapshot())
	if err != nil {
		return nil, err
	}
	fields := make(map[key]config.FieldErrors)
	for _, k := range transferOrder(selection(b.rows, nil, Options{}), b.rows) {
		v := b.rows[k]
		if v == nil || b.issues[k] != "" {
			continue
		}
		// Provide valid scratch subjects for externally referenced catalog entries.
		for _, dep := range dependencies(v) {
			if current[dep] != nil || b.rows[dep] != nil {
				continue
			}
			if dep.Section == "host" {
				continue
			}
			var subject any
			switch dep.Section {
			case "achievements":
				subject = &achievement{ID: dep.ID, Name: "External", Metric: store.ProgressionMetricMessageCount, Target: 1}
			case "dictionaries":
				subject = &config.Dictionary{ID: dep.ID, Name: dep.ID}
			case "awards":
				subject = &award{ID: dep.ID, Name: dep.ID, Points: 1, Layout: "card", ImageFit: "contain"}
			case "commands":
				subject = &command{ID: dep.ID, Trigger: "ext_" + digest([]byte(dep.ID))[:20], Action: store.CommandActionShowLeaderboard}
			case "characters":
				subject = &character{AICharacter: config.AICharacter{ID: dep.ID, Label: dep.ID, VoiceID: "external", DefaultDelivery: "neutral", Images: []config.AIImage{{ID: "external", Asset: "external.png"}}}}
			}
			if e := persist(db, cfg, subject, false); e != nil {
				b.issues[k] = e.Error()
				break
			}
			current[dep] = subject
		}
		if b.issues[k] != "" {
			continue
		}
		var e error
		if a, ok := v.(*achievement); ok {
			// An external catalog can only be checked on the destination profile.
			ai := cfg.Snapshot().AIMessages
			if a.CharacterID != "" && b.rows[key{"characters", a.CharacterID}] == nil {
				ai.Characters = append([]config.AICharacter{{ID: a.CharacterID, Images: []config.AIImage{{ID: a.ImageID}}}}, ai.Characters...)
			}
			if a.RuleID != "" && b.rows[key{"host", "host"}] == nil {
				ai.KeywordRules = append(ai.KeywordRules, config.KeywordRule{ID: a.RuleID})
			}
			e = persistAchievement(db, ai, a, current[k] != nil)
		} else {
			e = persist(db, cfg, v, current[k] != nil)
		}
		if e != nil {
			b.issues[k] = e.Error()
			if details := config.ValidationFields(e); len(details) > 0 {
				fields[k] = details
				b.issues[k] = "settings validation failed"
			}
			continue
		}
		current[k] = v
	}
	return fields, nil
}
