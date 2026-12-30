package config

import (
	"maps"
	"net"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Features controls explicitly enabled experimental behavior.
type Features struct {
	ExperimentalAIMessages bool `json:"experimental_ai_messages"`
}

// MarshalJSON omits the retired flag while accepting it from older configs.
func (Features) MarshalJSON() ([]byte, error) { return []byte(`{}`), nil }

// AIProvider describes a non-secret provider connection.
type AIProvider struct {
	SpeechMode               string `json:"speech_mode,omitempty"`
	WaitForComplete          bool   `json:"wait_for_complete,omitempty"`
	BufferMS                 int    `json:"buffer_ms,omitempty"`
	DecisionsModel           string `json:"decisions_model,omitempty"`
	DisableDecisionsFallback bool   `json:"disable_decisions_fallback,omitempty"`
	ServiceTier              string `json:"service_tier,omitempty"`
	ReasoningEffort          string `json:"reasoning_effort,omitempty"`
	Preset                   string `json:"preset"`
	BaseURL                  string `json:"base_url"`
	Model                    string `json:"model"`

	OutputMode     string `json:"output_mode"`
	OutputFormat   string `json:"output_format"`
	TimeoutSeconds int    `json:"timeout_seconds"`
}

// AIImageStyle preserves the presentation of imported command artwork.
type AIImageStyle struct {
	Layout       string `json:"layout"`
	ImageFit     string `json:"image_fit"`
	ImageSizePct int    `json:"image_size_pct"`
	SoundVolume  int    `json:"sound_volume"`
}

// AIImage is an operator-approved visual variation.
type AIImage struct {
	VoiceID     string       `json:"voice_id,omitempty"`
	Delivery    string       `json:"delivery,omitempty"`
	Style       AIImageStyle `json:"style,omitzero"`
	Asset       string       `json:"asset,omitempty"`
	ID          string       `json:"id"`
	CommandID   string       `json:"command_id"`
	Description string       `json:"description"`
}

// ChatAddress stores the primary name followed by optional aliases.
type ChatAddress struct {
	Names   []string `json:"names"`
	Enabled bool     `json:"enabled"`
}

// Matches reports whether a speaker token is a configured chat name.
func (a *ChatAddress) Matches(token string) bool {
	return a != nil && slices.ContainsFunc(a.Names, func(name string) bool { return strings.EqualFold(name, token) })
}

// AICharacter binds a selectable persona to a voice and image catalog.
type AICharacter struct {
	ChatAddress     *ChatAddress       `json:"chat_address,omitempty"`
	External        *ExternalCharacter `json:"external,omitempty"`
	ChatName        string             `json:"chat_name,omitempty"`
	UseWhen         string             `json:"use_when,omitempty"`
	SpeechDisabled  bool               `json:"speech_disabled,omitempty"`
	ID              string             `json:"id"`
	Label           string             `json:"label"`
	Description     string             `json:"description"`
	VoiceID         string             `json:"voice_id"`
	DefaultDelivery string             `json:"default_delivery"`
	Images          []AIImage          `json:"images"`
}

// AILimits bounds paid work and on-stream duration.
type AILimits struct {
	InputMaxChars          int `json:"input_max_chars"`
	SpeechMaxChars         int `json:"speech_max_chars"`
	BannerHoldSeconds      int `json:"banner_hold_seconds"`
	AudioMaxSeconds        int `json:"audio_max_seconds"`
	ViewerCooldownSeconds  int `json:"viewer_cooldown_seconds"`
	GlobalIntervalSeconds  int `json:"global_interval_seconds"`
	KeywordAirPauseSeconds int `json:"keyword_air_pause_seconds"`
	KeywordRequestsPerHour int `json:"keyword_requests_per_hour"`
	QueueCapacity          int `json:"queue_capacity"`
	LifetimeSeconds        int `json:"lifetime_seconds"`
	ReviewCapacity         int `json:"review_capacity"`
	ReviewTTLSeconds       int `json:"review_ttl_seconds"`
}

// AIChatContext controls the context sent for an addressed character reply.
type AIChatContext struct {
	DialoguePairs       int  `json:"dialogue_pairs"`
	DialogueBytes       int  `json:"dialogue_bytes"`
	TwitchQuote         bool `json:"twitch_quote"`
	RecentMessages      int  `json:"recent_messages"`
	RecentWindowSeconds int  `json:"recent_window_seconds"`
}

// AICommand routes an exact trigger to a configured character.
type AICommand struct {
	Trigger     string `json:"trigger"`
	CharacterID string `json:"character_id"`
	Enabled     bool   `json:"enabled"`
}

// AIReaction configures the delivery of a fixed host event.
type AIReaction struct {
	UseHistory  bool   `json:"use_history,omitempty"`
	Enabled     bool   `json:"enabled"`
	Instruction string `json:"instruction"`
}

// ValidReaction reports whether the event is one of the five fixed host reactions.
func ValidReaction(kind string) bool {
	switch kind {
	case "hi", "bye", "gg", "new_viewer", "returning_viewer":
		return true
	}
	return false
}

// AIMessages contains shared provider and interaction settings.
type AIMessages struct {
	Moderation   ModerationSettings    `json:"moderation,omitzero"`
	Dialogue     DialogueSettings      `json:"dialogue,omitzero"`
	Episodes     []Episode             `json:"episodes,omitempty"`
	ScenePolicy  ScenePolicy           `json:"scene_policy,omitzero"`
	External     ExternalDialogue      `json:"external"`
	Dictionaries []Dictionary          `json:"dictionaries,omitempty"`
	Articles     []DictionaryArticle   `json:"articles,omitempty"`
	KeywordRules []KeywordRule         `json:"keyword_rules,omitzero"`
	HostID       string                `json:"host_id,omitempty"`
	Reactions    map[string]AIReaction `json:"reactions,omitempty"`
	Paused       bool                  `json:"paused"`
	Commands     []AICommand           `json:"commands,omitempty"`

	SecondaryCheck bool `json:"secondary_check,omitempty"`

	LLM           AIProvider    `json:"llm"`
	TTS           AIProvider    `json:"tts"`
	StreamContext string        `json:"stream_context"`
	Denylist      []string      `json:"denylist"`
	Limits        AILimits      `json:"limits"`
	ChatContext   AIChatContext `json:"chat_context"`
	Characters    []AICharacter `json:"characters"`
}

// DefaultAIMessages returns conservative experiment defaults.
func DefaultAIMessages() AIMessages {
	return AIMessages{
		External:    ExternalDialogue{Name: "Стример", Cooldown: 3, Hourly: 60},
		LLM:         AIProvider{Preset: "openai", BaseURL: "https://api.openai.com/v1", OutputMode: "json_schema", TimeoutSeconds: 15},
		TTS:         AIProvider{Preset: "elevenlabs", BaseURL: "https://api.elevenlabs.io/v1", Model: "eleven_v4", OutputFormat: "mp3_44100_128", TimeoutSeconds: 30},
		Limits:      AILimits{InputMaxChars: 300, SpeechMaxChars: 600, AudioMaxSeconds: 30, BannerHoldSeconds: 4, ViewerCooldownSeconds: 60, GlobalIntervalSeconds: 10, KeywordAirPauseSeconds: 30, KeywordRequestsPerHour: 20, QueueCapacity: 3, LifetimeSeconds: 90, ReviewCapacity: 10, ReviewTTLSeconds: 300},
		ChatContext: AIChatContext{DialoguePairs: 3, DialogueBytes: 3000, RecentWindowSeconds: 60},
		Characters:  []AICharacter{}, Denylist: []string{},
	}
}

var aiImageExtension = regexp.MustCompile(`(?i)\.(png|jpe?g|webp)$`)
var addressName = regexp.MustCompile(`^[\p{L}][\p{L}\p{M}\p{N}_-]{0,63}$`)

var aiIdentifier = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)

// ValidAIEndpoint permits TLS providers and explicit loopback development servers only.
func ValidAIEndpoint(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return false
	}
	if u.Scheme == "https" {
		return true
	}
	ip := net.ParseIP(u.Hostname())
	return u.Scheme == "http" && (u.Hostname() == "localhost" || (ip != nil && ip.IsLoopback()))
}

// ModerationSettings are local to the operator profile.
type ModerationSettings struct {
	Profile string `json:"profile"`
	Custom  string `json:"custom_instructions"`
}

// Effective preserves the standard profile for older configurations.
func (m ModerationSettings) Effective() string {
	if m.Profile == "" {
		return "standard"
	}
	return m.Profile
}

// DialogueSettings controls live priority. Zero durations inherit defaults.
type DialogueSettings struct {
	Disabled   bool `json:"disabled"`
	NoFollowup bool `json:"no_followup"`
	Window     int  `json:"window_seconds"`
	Warn       int  `json:"warn_seconds"`
}

// AIEnabled reports whether any speech-producing interaction is enabled.
func (c Config) AIEnabled() bool {
	return !c.AIMessages.Paused
}

func (c *Config) validateAI(fields FieldErrors) {
	a := c.AIMessages
	a.validateExternal(fields)
	if !slices.Contains([]string{"standard", "family", "adult_no_obscenity", "custom"}, a.Moderation.Effective()) || utf8.RuneCountInString(a.Moderation.Custom) > 2000 {
		fields["ai_messages.moderation"] = "Invalid moderation profile or instructions"
	}
	if a.Dialogue.Window < 0 || a.Dialogue.Window > 30 || a.Dialogue.Warn < 0 || a.Dialogue.Warn > 300 {
		fields["ai_messages.dialogue"] = "Invalid dialogue timing"
	}
	a.validateDictionaries(fields)
	if !a.ValidEpisodes() {
		fields["ai_messages.episodes"] = "Invalid scene, cue or cast reference"
	}
	a.validateChatAddresses(fields)
	// Zero-value configs used by legacy callers do not configure the experiment.
	if !c.AIEnabled() && len(a.Commands) == 0 && a.LLM.BaseURL == "" && a.TTS.BaseURL == "" {
		return
	}
	for name, p := range map[string]AIProvider{"llm": a.LLM, "tts": a.TTS} {
		if !ValidAIEndpoint(p.BaseURL) {
			fields["ai_messages."+name+".base_url"] = "Use HTTPS or an explicit loopback HTTP endpoint."
		}
		maxTimeout := 60
		if name == "tts" {
			maxTimeout = 120
		}
		if p.TimeoutSeconds < 1 || p.TimeoutSeconds > maxTimeout {
			fields["ai_messages."+name+".timeout_seconds"] = "Timeout is outside the supported range."
		}

		if utf8.RuneCountInString(p.Model) > 200 {
			fields["ai_messages."+name+".model"] = "Choose a model (maximum 200 characters)."
		}
	}
	if utf8.RuneCountInString(a.LLM.DecisionsModel) > 200 {
		fields["ai_messages.llm.decisions_model"] = "Choose a model (maximum 200 characters)."
	}
	switch a.LLM.ServiceTier {
	case "", "default", "fast":
	default:
		fields["ai_messages.llm.service_tier"] = "Choose a supported processing tier."
	}
	switch a.LLM.ReasoningEffort {
	case "", "none", "low", "medium", "high", "xhigh", "max":
	default:
		fields["ai_messages.llm.reasoning_effort"] = "Choose a supported reasoning effort."
	}
	if a.LLM.OutputMode != "json_schema" && a.LLM.OutputMode != "json_object" {
		fields["ai_messages.llm.output_mode"] = "Choose json_schema or json_object."
	}
	switch a.TTS.SpeechMode {
	case "":
	case "stream", "turbo", "flash":
		model := map[string]string{"stream": "eleven_v4", "turbo": "eleven_v4_turbo", "flash": "eleven_flash_v2_5"}[a.TTS.SpeechMode]
		if a.TTS.Model != model {
			fields["ai_messages.tts.model"] = "Choose the matching speech model."
		}
	default:
		fields["ai_messages.tts.speech_mode"] = "Choose a supported speech mode."
	}
	switch a.TTS.BufferMS {
	case 0, 100, 250, 500, 1000:
	default:
		fields["ai_messages.tts.buffer_ms"] = "Choose a supported audio buffer."
	}
	if a.TTS.OutputFormat != "mp3_44100_128" {
		fields["ai_messages.tts.output_format"] = "Use mp3_44100_128 for this experiment."
	}
	limits := []struct {
		name            string
		value, min, max int
	}{
		{"input_max_chars", a.Limits.InputMaxChars, 1, 2000}, {"speech_max_chars", a.Limits.SpeechMaxChars, 1, 4000},
		{"banner_hold_seconds", a.Limits.BannerHoldSeconds, 0, 60}, {"audio_max_seconds", a.Limits.AudioMaxSeconds, 1, 60}, {"viewer_cooldown_seconds", a.Limits.ViewerCooldownSeconds, 0, 3600},
		{"keyword_air_pause_seconds", a.Limits.KeywordAirPauseSeconds, 0, 3600}, {"keyword_requests_per_hour", a.Limits.KeywordRequestsPerHour, 1, 3600},
		{"global_interval_seconds", a.Limits.GlobalIntervalSeconds, 0, 3600}, {"queue_capacity", a.Limits.QueueCapacity, 1, 20},
		{"lifetime_seconds", a.Limits.LifetimeSeconds, 1, 600}, {"review_capacity", a.Limits.ReviewCapacity, 1, 50}, {"review_ttl_seconds", a.Limits.ReviewTTLSeconds, 1, 1800},
	}
	for _, v := range limits {
		if v.value < v.min || v.value > v.max {
			fields["ai_messages.limits."+v.name] = "Value is outside the supported range."
		}
	}
	contextLimits := []struct {
		name            string
		value, min, max int
	}{
		{"dialogue_pairs", a.ChatContext.DialoguePairs, 0, 20},
		{"dialogue_bytes", a.ChatContext.DialogueBytes, 1, 24000},
		{"recent_messages", a.ChatContext.RecentMessages, 0, 20},
		{"recent_window_seconds", a.ChatContext.RecentWindowSeconds, 1, 3600},
	}
	for _, v := range contextLimits {
		if v.value < v.min || v.value > v.max {
			fields["ai_messages.chat_context."+v.name] = "Value is outside the supported range."
		}
	}
	if utf8.RuneCountInString(a.StreamContext) > 4000 || len(a.Denylist) > 200 || len(a.Characters) > 32 {
		fields["ai_messages"] = "Context, denylist or character catalog is too large."
	}
	for _, word := range a.Denylist {
		if strings.TrimSpace(word) == "" || utf8.RuneCountInString(word) > 200 {
			fields["ai_messages.denylist"] = "Use nonempty phrases of at most 200 characters."
		}
	}
	seen := map[string]bool{}
	for _, ch := range a.Characters {
		if !aiIdentifier.MatchString(ch.ID) || seen[ch.ID] || !aiIdentifier.MatchString(ch.VoiceID) || strings.TrimSpace(ch.Label) == "" || utf8.RuneCountInString(ch.Label) > 100 || utf8.RuneCountInString(ch.UseWhen) > 1000 || utf8.RuneCountInString(ch.Description) > 1000 || len(ch.Images) == 0 || len(ch.Images) > 50 {
			fields["ai_messages.characters"] = "Each character needs a unique ID, label, voice and 1–50 described images."
		}
		seen[ch.ID] = true
		if !ValidAIDelivery(ch.DefaultDelivery) {
			fields["ai_messages.characters"] = "Choose a supported default delivery."
		}
		images := map[string]bool{}
		for _, im := range ch.Images {
			if !aiIdentifier.MatchString(im.ID) || images[im.ID] || (im.CommandID == "" && im.Asset == "") || (im.Asset != "" && (!ValidOverlayAssetName(im.Asset) || !aiImageExtension.MatchString(im.Asset))) || utf8.RuneCountInString(im.Description) > 1000 {
				fields["ai_messages.characters"] = "Image IDs must be unique per character and reference a command."
			}
			if im.VoiceID != "" && !aiIdentifier.MatchString(im.VoiceID) || im.Delivery != "" && !ValidAIDelivery(im.Delivery) {
				fields["ai_messages.characters"] = "Choose a supported emotion voice and delivery."
			}
			images[im.ID] = true
		}
	}
	if !a.ValidKeywordRules(a.KeywordRules) {
		fields["ai_messages.keyword_rules"] = "Check rule names, groups, instruction, performer and emotions."
	}
	if a.HostID != "" && !seen[a.HostID] {
		fields["ai_messages.host_id"] = "Choose an existing host."
	}
	for kind, r := range a.Reactions {
		if !ValidReaction(kind) || utf8.RuneCountInString(r.Instruction) > 1000 || r.Enabled && (a.HostID == "" || strings.TrimSpace(r.Instruction) == "") {
			fields["ai_messages.reactions"] = "Choose a host and enter an instruction for each enabled reaction."
		}
	}
	owners := map[string]string{}
	for _, ch := range a.Characters {
		if ch.ChatName == "" {
			continue
		}
		name := strings.ToLower(ch.ChatName)
		if !aiIdentifier.MatchString(ch.ChatName) || owners[name] != "" {
			fields["ai_messages.characters"] = "Choose a unique character chat name."
		}
		owners[name] = ch.ID
	}
	triggers := map[string]bool{"m": true}
	for _, cmd := range a.Commands {
		trigger := strings.ToLower(cmd.Trigger)
		if owners[trigger] != "" && owners[trigger] != cmd.CharacterID || a.Reactions[trigger].Enabled || !aiIdentifier.MatchString(cmd.Trigger) || triggers[trigger] || !seen[cmd.CharacterID] {
			fields["ai_messages.commands"] = "Choose a unique trigger and an existing character."
		}
		triggers[trigger] = true
	}
}

// addressKey uses the same Unicode equivalence classes as strings.EqualFold.
func addressKey(name string) string {
	return strings.Map(func(r rune) rune {
		first := r
		for next := unicode.SimpleFold(r); next != r; next = unicode.SimpleFold(next) {
			first = min(first, next)
		}
		return first
	}, name)
}

func (a AIMessages) validateChatAddresses(fields FieldErrors) {
	const key = "ai_messages.characters.chat_address"
	owners := make(map[string]string)
	for _, c := range a.Characters {
		owners[addressKey(c.ChatName)] = c.ID
	}
	for _, b := range a.Commands {
		owners[addressKey(b.Trigger)] = b.CharacterID
	}
	seen := make(map[string]bool)
	for _, ch := range a.Characters {
		addr := ch.ChatAddress
		if addr == nil {
			continue
		}
		if len(addr.Names) > 32 || (addr.Enabled && len(addr.Names) == 0) {
			fields[key] = "Enter a primary name and up to 31 aliases."
			return
		}
		for _, name := range addr.Names {
			if !addressName.MatchString(name) {
				fields[key] = "Use one word per chat name."
				return
			}
			folded := addressKey(name)
			if seen[folded] || (owners[folded] != "" && owners[folded] != ch.ID) {
				fields[key] = "Choose a unique character chat name."
				return
			}
			seen[folded] = true
		}
	}
}

// SetCharacterChatNames fills pre-upgrade names while preserving legacy command aliases.
func (a *AIMessages) SetCharacterChatNames() bool {
	used := make(map[string]bool)
	primary := make(map[string]string)
	for _, cmd := range a.Commands {
		used[strings.ToLower(cmd.Trigger)] = true
		if primary[cmd.CharacterID] == "" {
			primary[cmd.CharacterID] = cmd.Trigger
		}
	}
	for _, ch := range a.Characters {
		if ch.ChatAddress != nil {
			for _, name := range ch.ChatAddress.Names {
				used[strings.ToLower(name)] = true
			}
		}
		if ch.ChatName != "" {
			used[strings.ToLower(ch.ChatName)] = true
		}
	}
	changed := false
	for i, ch := range a.Characters {
		if ch.ChatName != "" {
			continue
		}
		name := primary[ch.ID]
		if name == "" {
			name = strings.ToLower(ch.Label)
			if !aiIdentifier.MatchString(name) || used[name] {
				name = strings.ToLower(ch.ID)
			}
			for n := 1; used[name]; n++ {
				name = "character-" + strconv.Itoa(n)
			}
		}
		a.Characters[i].ChatName = name
		used[strings.ToLower(name)] = true
		changed = true
	}
	return changed
}

// ValidAIDelivery reports whether a semantic direction belongs to the fixed vocabulary.
func ValidAIDelivery(s string) bool {
	switch s {
	case "neutral", "warm", "excited", "dry", "urgent", "whisper":
		return true
	}
	return false
}

// Clone returns a settings snapshot with independent slice storage.
func (a AIMessages) Clone() AIMessages {
	a.Episodes = slices.Clone(a.Episodes)
	for i := range a.Episodes {
		e := &a.Episodes[i]
		e.Scenes = slices.Clone(e.Scenes)
		for j := range e.Scenes {
			sc := &e.Scenes[j]
			sc.Cast = maps.Clone(sc.Cast)
			sc.ScriptOnly = slices.Clone(sc.ScriptOnly)
			sc.Cues = slices.Clone(sc.Cues)
		}
	}
	a.Dictionaries = append([]Dictionary(nil), a.Dictionaries...)
	a.Articles = append([]DictionaryArticle(nil), a.Articles...)
	for i := range a.Articles {
		a.Articles[i].Aliases = slices.Clone(a.Articles[i].Aliases)
	}
	a.KeywordRules = cloneKeywordRules(a.KeywordRules)
	a.Reactions = maps.Clone(a.Reactions)
	a.Denylist = append([]string{}, a.Denylist...)
	a.Commands = append([]AICommand(nil), a.Commands...)
	a.Characters = append([]AICharacter{}, a.Characters...)
	for i := range a.Characters {
		if v := a.Characters[i].ChatAddress; v != nil {
			a.Characters[i].ChatAddress = &ChatAddress{Enabled: v.Enabled, Names: slices.Clone(v.Names)}
		}
		if v := a.Characters[i].External; v != nil {
			copyValue := *v
			a.Characters[i].External = &copyValue
		}
		a.Characters[i].Images = append([]AIImage{}, a.Characters[i].Images...)
	}
	return a
}
