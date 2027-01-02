package config

import (
	"bytes"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

// KeywordRule groups alternatives within a group and requires every group.
type KeywordRule struct {
	ID                string     `json:"id"`
	Name              string     `json:"name"`
	Enabled           bool       `json:"enabled"`
	CharacterID       string     `json:"character_id,omitempty"`
	ImageIDs          []string   `json:"image_ids,omitempty"`
	Groups            [][]string `json:"groups"`
	Instruction       string     `json:"instruction"`
	AllowTypo         bool       `json:"allow_typo"`
	ExactMatch        bool       `json:"exact_match,omitempty"`
	PriorityOverNames bool       `json:"priority_over_names,omitempty"`
}

// UnmarshalJSON replaces a rule, including omitted optional bindings, when a
// config update reuses the backing array of a previous ordered rule list.
func (r *KeywordRule) UnmarshalJSON(data []byte) error {
	type record KeywordRule
	var value record
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&value); err != nil {
		return err
	}
	*r = KeywordRule(value)
	return nil
}

// ValidKeywordRules checks rule size limits and character catalog references.
func (a AIMessages) ValidKeywordRules(rules []KeywordRule) bool {
	return len(a.KeywordRuleErrors(rules)) == 0
}

// KeywordRuleErrors identifies the first invalid field in the ordered rules.
func (a AIMessages) KeywordRuleErrors(rules []KeywordRule) FieldErrors {
	const path = "ai_messages.keyword_rules"
	if len(rules) > 32 {
		return FieldErrors{path: "Use at most 32 keyword rules."}
	}
	ids := map[string]bool{}
	for i, r := range rules {
		if ids[r.ID] || !aiIdentifier.MatchString(r.ID) {
			return FieldErrors{fmt.Sprintf("%s.%d.id", path, i): "Use a valid, unique rule ID."}
		}
		if field, message := a.keywordRuleError(r); field != "" {
			return FieldErrors{fmt.Sprintf("%s.%d.%s", path, i, field): message}
		}
		ids[r.ID] = true
	}
	return nil
}

func (a AIMessages) keywordRuleError(r KeywordRule) (field, message string) {
	switch {
	case r.PriorityOverNames && !r.ExactMatch:
		return "priority_over_names", "Priority requires whole-message matching."
	case r.ExactMatch && r.AllowTypo:
		return "allow_typo", "Whole-message matching requires exact spelling."
	case r.ExactMatch && len(r.Groups) != 1:
		return "groups", "Enter whole-message alternatives on one line."
	case strings.TrimSpace(r.Name) == "" || utf8.RuneCountInString(r.Name) > 100:
		return "name", "Enter a rule name of 1–100 characters."
	case strings.TrimSpace(r.Instruction) == "" || utf8.RuneCountInString(r.Instruction) > 2000:
		return "instruction", "Enter an instruction of 1–2000 characters."
	case len(r.ImageIDs) > 50:
		return "image_ids", "Choose at most 50 emotions."
	}
	target := r.CharacterID
	if target == "" {
		target = a.HostID
	}
	if target != "" || r.Enabled || len(r.ImageIDs) > 0 {
		i := slices.IndexFunc(a.Characters, func(c AICharacter) bool { return c.ID == target })
		if i < 0 {
			return "character_id", "Select an existing character or assign a host."
		}
		for j, id := range r.ImageIDs {
			if !slices.ContainsFunc(a.Characters[i].Images, func(im AIImage) bool { return im.ID == id }) {
				return fmt.Sprintf("image_ids.%d", j), "Choose an emotion available on the selected character."
			}
		}
	}
	return ValidatePhraseGroups(r.Groups)
}

// ValidatePhraseGroups checks the shared chat phrase syntax and limits.
func ValidatePhraseGroups(groups [][]string) (field, message string) {
	if len(groups) < 1 || len(groups) > 8 {
		return "groups", "Use 1–8 phrase groups."
	}
	for i, group := range groups {
		if len(group) == 0 || len(group) > 32 {
			return fmt.Sprintf("groups.%d", i), "Use 1–32 alternatives per phrase group."
		}
		for j, phrase := range group {
			if utf8.RuneCountInString(phrase) > 100 || strings.IndexFunc(phrase, func(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) }) < 0 {
				return fmt.Sprintf("groups.%d.%d", i, j), "Use a phrase of at most 100 characters containing a letter or digit."
			}
		}
	}
	return "", ""
}

func cloneKeywordRules(rules []KeywordRule) []KeywordRule {
	rules = slices.Clone(rules)
	for i := range rules {
		r := &rules[i]
		r.ImageIDs = slices.Clone(r.ImageIDs)
		r.Groups = slices.Clone(r.Groups)
		for j := range r.Groups {
			r.Groups[j] = slices.Clone(r.Groups[j])
		}
	}
	return rules
}
