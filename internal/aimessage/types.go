// Package aimessage prepares moderated viewer messages without blocking chat ingestion.
package aimessage

import (
	"encoding/json"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

// Domain errors distinguish invalid input, stale actions and unavailable service.
var (
	// ErrInvalid indicates invalid input or provider output.
	ErrInvalid        = errors.New("invalid AI message")
	ErrConflict       = errors.New("AI message state conflict")
	ErrUnavailable    = errors.New("AI messages unavailable")
	ErrProviderPaused = errors.Errorf("%w: provider failure requires resume", ErrUnavailable)
	ErrNotFound       = errors.New("AI message not found")
)

// Segment separates spoken text from a semantic delivery direction.
type Segment struct {
	Text     string `json:"text"`
	Delivery string `json:"delivery"`
}

// Verdict is a three-way moderation result.
type Verdict struct {
	Decision   string `json:"decision"`
	ReasonCode string `json:"reason_code"`
	Reason     string `json:"reason"`
}

// Prepared is a validated candidate, not an executable model action.
type Prepared struct {
	RuleID        string    `json:"rule_id,omitempty"`
	DisplayText   string    `json:"display_text"`
	Segments      []Segment `json:"segments"`
	CharacterID   string    `json:"character_id"`
	ImageID       string    `json:"image_id"`
	InputDecision string    `json:"input_decision"`
	ReasonCode    string    `json:"reason_code"`
	Reason        string    `json:"reason"`
}

// SpokenText joins the spoken segments without provider tags.
func (p Prepared) SpokenText() string {
	var b strings.Builder
	for i, s := range p.Segments {
		if i > 0 {
			b.WriteByte(' ')
		}
		b.WriteString(s.Text)
	}
	return b.String()
}

// Presentation snapshots operator-owned media and voice bindings.
type Presentation struct {
	ImageAsset   string `json:"image_asset"`
	Layout       string `json:"layout"`
	ImageFit     string `json:"image_fit"`
	ImageSizePct int    `json:"image_size_pct"`
	SoundVolume  int    `json:"sound_volume"`
	CommandID    string `json:"command_id"`
	VoiceID      string `json:"voice_id"`
}

// Job is the versioned local audit representation of one request.
type Job struct {
	waitExtension     time.Duration
	ModerationStage   string                 `json:"moderation_stage,omitempty"`
	ModerationProfile string                 `json:"moderation_profile,omitempty"`
	Streamer          bool                   `json:"streamer,omitempty"`
	Candidates        []KeywordCandidate     `json:"keyword_candidates,omitempty"`
	Keyword           *config.KeywordRule    `json:"keyword,omitempty"`
	ViewerContext     *store.GreetingContext `json:"viewer_context,omitempty"`
	Reaction          string                 `json:"reaction,omitempty"`
	SessionID         string                 `json:"session_id,omitempty"`
	Dialogue          *Dialogue              `json:"dialogue,omitempty"`
	Calls             []CallMetric           `json:"calls,omitempty"`
	PublicText        string                 `json:"public_text,omitempty"`
	CharacterName     string                 `json:"character_name,omitempty"`
	TargetID          string                 `json:"target_id,omitempty"`
	Kind              string                 `json:"kind,omitempty"`
	ID                string                 `json:"id"`
	Revision          int                    `json:"revision"`
	State             string                 `json:"state"`
	CreatedAt         time.Time              `json:"created_at"`
	UpdatedAt         time.Time              `json:"updated_at"`
	ExpiresAt         time.Time              `json:"expires_at"`
	ReviewExpiresAt   *time.Time             `json:"review_expires_at,omitempty"`
	Platform          string                 `json:"platform"`
	MessageID         string                 `json:"message_id"`
	ViewerID          string                 `json:"viewer_id"`
	Name              string                 `json:"name"`
	OriginalText      string                 `json:"original_text"`
	Prepared          *Prepared              `json:"prepared,omitempty"`
	Decision          string                 `json:"decision,omitempty"`
	ReasonCode        string                 `json:"reason_code,omitempty"`
	Reason            string                 `json:"reason,omitempty"`
	Failure           *Failure               `json:"failure,omitempty"`
	Retryable         bool                   `json:"retryable,omitempty"`
	ErrorCode         string                 `json:"error_code,omitempty"`
	Presentation      Presentation           `json:"presentation"`
	AudioAsset        string                 `json:"audio_asset,omitempty"`
	AudioDurationMS   int                    `json:"audio_duration_ms,omitempty"`
	Usage             []json.RawMessage      `json:"usage"`
	StageTimings      map[string]int64       `json:"stage_timings"`
	ConfigRevision    string                 `json:"config_revision"`
	Approved          bool                   `json:"approved"`
}

func terminal(state string) bool {
	switch state {
	case "skipped", "rejected", "expired", "canceled", "failed", "dispatched":
		return true
	}
	return false
}

// IsSpeechTrigger recognizes the built-in catalog name and its compatibility alias.
func IsSpeechTrigger(name string) bool {
	return strings.EqualFold(name, "say") || strings.EqualFold(name, "m")
}

// ParseInteraction matches an exact chat token before interpreting its payload.
func ParseInteraction(line string, cfg config.Config) (text, target string, matched bool) {
	line = strings.TrimSpace(line)
	if !strings.HasPrefix(line, "!") {
		i := strings.IndexFunc(line, addressSeparator)
		if i <= 0 {
			return "", "", false
		}
		payload := strings.TrimLeftFunc(line[i:], addressSeparator)
		if payload == "" {
			return "", "", false
		}
		for _, ch := range cfg.AIMessages.Characters {
			if a := ch.ChatAddress; a != nil && a.Enabled && a.Matches(line[:i]) {
				return payload, ch.ID, true
			}
		}
		return "", "", false
	}
	token := line
	if i := strings.IndexFunc(line, unicode.IsSpace); i >= 0 {
		token, text = line[:i], strings.TrimSpace(line[i:])
	}
	for _, cmd := range cfg.AIMessages.Commands {
		if cmd.Enabled && strings.EqualFold(token, "!"+cmd.Trigger) {
			return text, cmd.CharacterID, true
		}
	}
	if strings.HasPrefix(token, "!") && IsSpeechTrigger(token[1:]) {
		return text, "", true
	}
	return "", "", false
}

func addressSeparator(r rune) bool {
	return unicode.IsSpace(r) || r == ',' || r == ':' || r == '!'
}

func (j Job) isGreeting() bool {
	if j.Keyword != nil {
		return false
	}
	return j.Reaction == "hi" || j.Reaction == "new_viewer" || j.Reaction == "returning_viewer"
}

// speechTarget strips only a complete known chat name, leaving other input intact.
func speechTarget(c config.AIMessages, text string) (string, string, error) {
	trimmed := strings.TrimSpace(text)
	name, phrase := trimmed, ""
	if n := strings.IndexFunc(trimmed, unicode.IsSpace); n >= 0 {
		name, phrase = trimmed[:n], strings.TrimSpace(trimmed[n:])
	}
	var id string
	for _, binding := range c.Commands {
		if strings.EqualFold(name, binding.Trigger) {
			id = binding.CharacterID
			break
		}
	}
	for _, ch := range c.Characters {
		if !ch.ChatAddress.Matches(name) && (id == "" || ch.ID != id) && (ch.ChatName == "" || !strings.EqualFold(name, ch.ChatName)) {
			continue
		}
		if phrase == "" {
			return "", "", decline(ErrInvalid, "invalid_text", 0)
		}
		if ch.SpeechDisabled {
			return "", "", decline(ErrUnavailable, "character_not_configured", 0)
		}
		return ch.ID, phrase, nil
	}
	return "", text, nil
}

func (p Prepared) applyEmotionDelivery(c config.AIMessages) {
	for _, ch := range c.Characters {
		if ch.ID != p.CharacterID {
			continue
		}
		for _, im := range ch.Images {
			if im.ID != p.ImageID || im.Delivery == "" {
				continue
			}
			for i := range p.Segments {
				p.Segments[i].Delivery = im.Delivery
			}
			return
		}
	}
}

func validText(s string, limit int) bool {
	if strings.TrimSpace(s) == "" || !utf8.ValidString(s) || utf8.RuneCountInString(s) > limit {
		return false
	}
	for _, r := range s {
		if unicode.IsControl(r) || unicode.In(r, unicode.Cf) {
			return false
		}
	}
	return true
}
func validDecision(s string) bool { return s == "allow" || s == "reject" || s == "review" }
func validateCandidate(p Prepared, c config.AIMessages, kind string) error {
	if kind == "keyword_reaction" && p.InputDecision == "skip" && p.DisplayText == "" && len(p.Segments) == 0 {
		return nil
	}
	return validatePrepared(p, c)
}
func validatePrepared(p Prepared, c config.AIMessages) error {
	invalid := func(field, rule string) error {
		return &ProviderError{Code: "schema_mismatch", Field: field, Rule: rule}
	}
	switch {
	case !validDecision(p.InputDecision):
		return invalid("input_decision", "invalid_enum")
	case len(p.Reason) > 2000:
		return invalid("reason", "too_long")
	case len(p.ReasonCode) > 100:
		return invalid("reason_code", "too_long")
	case p.InputDecision == "reject":
		return nil
	case !validText(p.DisplayText, 600):
		return invalid("display_text", "invalid_text")
	case len(p.Segments) == 0 || len(p.Segments) > 30:
		return invalid("segments", "invalid_count")
	case !validText(p.SpokenText(), c.Limits.SpeechMaxChars):
		return invalid("segments", "invalid_spoken_text")
	}
	for _, s := range p.Segments {
		if strings.ContainsAny(s.Text, "[]<>") || !validText(s.Text, c.Limits.SpeechMaxChars) {
			return invalid("segments[].text", "invalid_text")
		}
		if !config.ValidAIDelivery(s.Delivery) {
			return invalid("segments[].delivery", "invalid_enum")
		}
	}
	for _, ch := range c.Characters {
		if ch.ID != p.CharacterID {
			continue
		}
		for _, im := range ch.Images {
			if im.ID == p.ImageID {
				return nil
			}
		}
		return invalid("image_id", "unknown_image")
	}
	return invalid("character_id", "unknown_character")
}
