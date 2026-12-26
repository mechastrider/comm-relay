package config

import (
	"strconv"
	"strings"
	"unicode/utf8"
)

// ExternalDialogue holds profile-local controls for streamer addresses.
type ExternalDialogue struct {
	Enabled      bool   `json:"enabled"`
	Name         string `json:"name"`
	Role         string `json:"role"`
	HideQuestion bool   `json:"hide_question"`
	RecentChat   bool   `json:"recent_chat"`
	Cooldown     int    `json:"cooldown_seconds"`
	Hourly       int    `json:"requests_per_hour"`
}

// ExternalCharacter is the portable voice routing configuration.
type ExternalCharacter struct {
	Enabled      bool   `json:"enabled"`
	VoiceNames   string `json:"voice_names"`
	Relationship string `json:"relationship"`
}

// Names returns ordered, nonempty voice aliases.
func (e ExternalCharacter) Names() []string {
	var names []string
	for _, n := range strings.Split(e.VoiceNames, ",") {
		if n = strings.TrimSpace(n); n != "" {
			names = append(names, n)
		}
	}
	return names
}
func (a AIMessages) validateExternal(fields FieldErrors) {
	e := a.External
	if e.Enabled && (strings.TrimSpace(e.Name) == "" || utf8.RuneCountInString(e.Name) > 80 || utf8.RuneCountInString(e.Role) > 2000 || e.Cooldown < 0 || e.Cooldown > 3600 || e.Hourly < 1 || e.Hourly > 3600) {
		fields["ai_messages.external"] = "Check streamer name, role and limits."
	}
	used := map[string]string{}
	for i, ch := range a.Characters {
		x := ch.External
		if x == nil || !x.Enabled {
			continue
		}
		key := "ai_messages.characters." + strconv.Itoa(i) + ".external"
		if len(x.Names()) == 0 || utf8.RuneCountInString(x.VoiceNames) > 500 || utf8.RuneCountInString(x.Relationship) > 2000 {
			fields[key] = "Check voice names and relationship."
		}
		for _, n := range x.Names() {
			k := strings.ToLower(n)
			if label, ok := used[k]; ok {
				fields[key] = "Duplicate voice name: " + n + " (" + label + ", " + ch.Label + ")"
			}
			used[k] = ch.Label
		}
	}
}
