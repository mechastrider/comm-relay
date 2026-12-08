package config

import (
	"bytes"
	"encoding/json"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

// KeywordRule groups alternatives within a group and requires every group.
type KeywordRule struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	Enabled     bool       `json:"enabled"`
	CharacterID string     `json:"character_id,omitempty"`
	ImageIDs    []string   `json:"image_ids,omitempty"`
	Groups      [][]string `json:"groups"`
	Instruction string     `json:"instruction"`
	AllowTypo   bool       `json:"allow_typo"`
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
	if len(rules) > 32 {
		return false
	}
	ids := map[string]bool{}
	for _, r := range rules {
		if ids[r.ID] || !aiIdentifier.MatchString(r.ID) || strings.TrimSpace(r.Name) == "" || utf8.RuneCountInString(r.Name) > 100 || strings.TrimSpace(r.Instruction) == "" || utf8.RuneCountInString(r.Instruction) > 1000 || len(r.Groups) == 0 || len(r.Groups) > 8 || len(r.ImageIDs) > 50 {
			return false
		}
		ids[r.ID] = true
		target := r.CharacterID
		if target == "" {
			target = a.HostID
		}
		if target != "" || r.Enabled || len(r.ImageIDs) > 0 {
			i := slices.IndexFunc(a.Characters, func(c AICharacter) bool { return c.ID == target })
			if i < 0 {
				return false
			}
			for _, id := range r.ImageIDs {
				if !slices.ContainsFunc(a.Characters[i].Images, func(im AIImage) bool { return im.ID == id }) {
					return false
				}
			}
		}
		for _, group := range r.Groups {
			if len(group) == 0 || len(group) > 16 {
				return false
			}
			for _, phrase := range group {
				if utf8.RuneCountInString(phrase) > 100 || strings.IndexFunc(phrase, func(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) }) < 0 {
					return false
				}
			}
		}
	}
	return true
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
