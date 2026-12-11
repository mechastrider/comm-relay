package config

import "slices"

// ReactionFilter matches stable identifiers of a dispatched AI response.
type ReactionFilter struct {
	ResponseType string `json:"response_type,omitempty"`
	CharacterID  string `json:"character_id,omitempty"`
	ImageID      string `json:"image_id,omitempty"`
	RuleID       string `json:"rule_id,omitempty"`
}

// Matches reports whether a dispatched response satisfies every specified dimension.
func (f ReactionFilter) Matches(response ReactionFilter) bool {
	return (f.ResponseType == "" || f.ResponseType == response.ResponseType) &&
		(f.CharacterID == "" || f.CharacterID == response.CharacterID) &&
		(f.ImageID == "" || f.ImageID == response.ImageID) &&
		(f.RuleID == "" || f.RuleID == response.RuleID)
}

// ValidateCatalog checks references against the effective profile catalog.
func (f ReactionFilter) ValidateCatalog(ai AIMessages) error {
	if f.CharacterID != "" {
		i := slices.IndexFunc(ai.Characters, func(c AICharacter) bool { return c.ID == f.CharacterID })
		if i < 0 {
			return FieldErrors{"character_id": "Unknown character."}
		}
		if f.ImageID != "" && !slices.ContainsFunc(ai.Characters[i].Images, func(im AIImage) bool { return im.ID == f.ImageID }) {
			return FieldErrors{"image_id": "Unknown image for the selected character."}
		}
	} else if f.ImageID != "" {
		return FieldErrors{"image_id": "Select the character that owns this image."}
	}
	if f.RuleID != "" && !slices.ContainsFunc(ai.KeywordRules, func(r KeywordRule) bool { return r.ID == f.RuleID }) {
		return FieldErrors{"rule_id": "Unknown host reaction rule."}
	}
	return nil
}
