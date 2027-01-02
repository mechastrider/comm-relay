package config

import (
	"regexp"
	"slices"
	"strings"
)

// Episode is the portable unit of authored content. Runtime history never lives here.
type Episode struct {
	ID          string  `json:"id"`
	Order       int     `json:"order"`
	Title       string  `json:"title"`
	Description string  `json:"description,omitempty"`
	Context     string  `json:"context,omitempty"`
	Streamer    string  `json:"streamer,omitempty"`
	Viewers     string  `json:"viewers,omitempty"`
	Scenes      []Scene `json:"scenes"`
}

// Scene combines a script with explicit witnesses and their private notes.
type Scene struct {
	ID          string            `json:"id"`
	Title       string            `json:"title"`
	Description string            `json:"description,omitempty"`
	Context     string            `json:"context,omitempty"`
	ScriptOnly  []string          `json:"script_only,omitempty"`
	Cast        map[string]string `json:"cast"`
	Cues        []Cue             `json:"cues"`
}

// TakeInputs records the last generated or explicitly accepted sound settings.
// Image is provenance only and does not participate in audio compatibility.
type TakeInputs struct {
	Character string `json:"character"`
	Text      string `json:"text"`
	Voice     string `json:"voice_id"`
	Delivery  string `json:"delivery"`
	Image     string `json:"image"`
}

// Cue describes one ordered line, pause or operator checkpoint.
type Cue struct {
	ID        string     `json:"id"`
	Kind      string     `json:"kind"`
	Character string     `json:"character,omitempty"`
	Image     string     `json:"image,omitempty"`
	Text      string     `json:"text,omitempty"`
	Hint      string     `json:"hint,omitempty"`
	Millis    int        `json:"millis,omitempty"`
	Audio     string     `json:"audio,omitempty"`
	Inputs    TakeInputs `json:"take_inputs,omitzero"`
	Take      string     `json:"take,omitempty"`
}

// ScenePolicy controls which notifications wait for playback to finish.
type ScenePolicy struct {
	DropAwards   bool `json:"drop_awards"`
	DropProgress bool `json:"drop_progress"`
}

var sceneID = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,96}$`)

// ValidEpisodes checks stable IDs, performer references and cue bounds.
func (a AIMessages) ValidEpisodes() bool {
	ids := map[string]bool{}
	unique := func(id string) bool {
		if ids[id] || !sceneID.MatchString(id) {
			return false
		}
		ids[id] = true
		return true
	}
	for _, e := range a.Episodes {
		if !unique(e.ID) || strings.TrimSpace(e.Title) == "" || len(e.Title) > 512 {
			return false
		}
		for _, sc := range e.Scenes {
			if !unique(sc.ID) || strings.TrimSpace(sc.Title) == "" || len(sc.Title) > 512 || len(sc.Cues) > 500 {
				return false
			}
			for i, id := range sc.ScriptOnly {
				if _, ok := sc.Cast[id]; !ok || slices.Contains(sc.ScriptOnly[:i], id) {
					return false
				}
			}
			for id := range sc.Cast {
				if !slices.ContainsFunc(a.Characters, func(ch AICharacter) bool { return ch.ID == id }) {
					return false
				}
			}
			for _, q := range sc.Cues {
				if !unique(q.ID) || len(q.Text) > 8000 || len(q.Hint) > 8000 {
					return false
				}
				if len(q.Inputs.Text) > 8000 || q.Kind != "line" && (q.Audio != "" || q.Take != "" || q.Inputs != (TakeInputs{})) {
					return false
				}
				switch q.Kind {
				case "line":
					if _, ok := sc.Cast[q.Character]; !ok || strings.TrimSpace(q.Text) == "" || q.Image == "" || q.Audio != "" && !ValidOverlayAssetName(q.Audio) {
						return false
					}
				case "pause":
					if q.Millis < 1 || q.Millis > 3600000 {
						return false
					}
				case "streamer", "wait":
				default:
					return false
				}
			}
		}
	}
	return true
}
