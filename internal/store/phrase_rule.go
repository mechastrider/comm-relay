package store

import (
	"database/sql/driver"
	"encoding/json"

	"github.com/mechastrider/comm-relay/internal/config"
)

// PhraseRule is the portable configuration of an automatic screen effect.
type PhraseRule struct {
	Enabled      bool       `json:"enabled" yaml:"enabled"`
	Groups       [][]string `json:"groups" yaml:"groups"`
	AllowTypo    bool       `json:"allow_typo" yaml:"allow_typo"`
	PauseSeconds *int       `json:"pause_seconds,omitempty" yaml:"pause_seconds,omitempty"`
}

// Pause returns the automatic cooldown in seconds.
func (r *PhraseRule) Pause() int {
	if r.PauseSeconds == nil {
		return 30
	}
	return *r.PauseSeconds
}

// Validate checks that the rule belongs to an effect and uses valid phrase groups.
func (r *PhraseRule) Validate(action string) error {
	if r == nil {
		return nil
	}
	message := ""
	switch {
	case !IsScreenEffect(action):
		message = "Phrase rules require a screen effect."
	case r.Pause() < 0 || r.Pause() > 86400:
		message = "Use a pause between 0 and 86400 seconds."
	case r.Enabled || len(r.Groups) > 0:
		_, message = config.ValidatePhraseGroups(r.Groups)
	}
	if message != "" {
		return commandCatalogValidationError(map[string]string{"phrase_rule": message})
	}
	return nil
}

// Value encodes the optional column in the same transaction as the action.
func (r *PhraseRule) Value() (driver.Value, error) {
	if r == nil {
		return nil, nil
	}
	data, err := json.Marshal(r)
	return string(data), err
}
