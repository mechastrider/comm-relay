package aimessage

import (
	"context"
	"net/http"
	"slices"

	"strings"
	"time"

	"github.com/muonsoft/clog"

	"unicode/utf8"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
	"github.com/mechastrider/comm-relay/internal/store"
)

// PreviewResult is private rehearsal output, never a production job or asset.
type PreviewResult struct {
	Prepared        Prepared     `json:"prepared"`
	Presentation    Presentation `json:"presentation"`
	Audio           []byte       `json:"audio,omitempty"`
	AudioMIME       string       `json:"audio_mime,omitempty"`
	DurationSeconds float64      `json:"duration_seconds,omitempty"`
}

// Preview rehearses one saved character without publishing or persisting output.
func (s *Service) Preview(ctx context.Context, characterID, text string) (PreviewResult, error) {
	return s.PreviewMode(ctx, characterID, text, "character_reply", "")
}

// PreviewMode rehearses a saved performer and optional emotion in isolation.
func (s *Service) PreviewMode(ctx context.Context, characterID, text, kind, image string) (PreviewResult, error) {
	if kind == "keyword_reaction" || kind == "host_reaction" {
		return PreviewResult{}, ErrInvalid
	}
	return s.preview(ctx, characterID, image, Utterance{Kind: kind, Text: text, TargetID: characterID})
}

// GreetingPreview contains an operator draft and a synthetic encounter, never a viewer ID.
type GreetingPreview struct {
	Sample      string `json:"sample"`
	Instruction string `json:"instruction"`
	UseHistory  bool   `json:"use_history"`
}

// PreviewGreeting uses the saved host and the same preparation and verification as a live greeting.
func (s *Service) PreviewGreeting(ctx context.Context, sample GreetingPreview) (PreviewResult, error) {
	host := s.cfg.Snapshot().AIMessages.HostID
	if host == "" || strings.TrimSpace(sample.Instruction) == "" || utf8.RuneCountInString(sample.Instruction) > 1000 {
		return PreviewResult{}, ErrInvalid
	}
	history := store.GreetingContext{}
	switch sample.Sample {
	case "first":
		history.Familiarity = "first_encounter"
	case "regular":
		history.Familiarity = "regular"
	case "return":
		history.Familiarity = "regular"
		history.LongBreak = true
	default:
		return PreviewResult{}, ErrInvalid
	}
	request := Utterance{Kind: "host_reaction", Text: "👋", ViewerName: "Alex", TargetID: host, Instruction: sample.Instruction}
	if sample.UseHistory {
		request.ViewerContext = &history
	}
	return s.preview(ctx, host, "", request)
}

// CheckKeywords validates a draft and runs the same local match as chat ingestion.
func (s *Service) CheckKeywords(text string, rules []config.KeywordRule) (KeywordMatch, error) {
	c := s.cfg.Snapshot().AIMessages
	validationRules := slices.Clone(rules)
	for i := range validationRules {
		validationRules[i].Enabled = false
	}
	if !validText(text, c.Limits.InputMaxChars) || !c.ValidKeywordRules(validationRules) {
		return KeywordMatch{}, ErrInvalid
	}
	return MatchKeywords(text, rules), nil
}

// PreviewKeyword rehearses the eligible draft rule without creating a live job.
func (s *Service) PreviewKeyword(ctx context.Context, text string, rule config.KeywordRule) (PreviewResult, error) {
	rule.Enabled = true
	match, err := s.CheckKeywords(text, []config.KeywordRule{rule})
	if err != nil || match.RuleID == "" {
		return PreviewResult{}, ErrInvalid
	}
	target := rule.CharacterID
	if target == "" {
		target = s.cfg.Snapshot().AIMessages.HostID
	}
	return s.preview(ctx, target, "", Utterance{Kind: "keyword_reaction", Text: text, TargetID: target, Instruction: rule.Instruction, ImageIDs: rule.ImageIDs})
}

func (s *Service) preview(ctx context.Context, characterID, image string, request Utterance) (result PreviewResult, failure error) {
	kind, text := request.Kind, request.Text
	if kind == "" {
		kind = "character_reply"
	}
	if kind != "speech" && kind != "character_reply" && kind != "host_reaction" && kind != "keyword_reaction" {
		return result, ErrInvalid
	}

	c := s.cfg.Snapshot()
	revision := configRevision(c)
	text = strings.TrimSpace(text)
	if !validText(text, c.AIMessages.Limits.InputMaxChars) {
		return result, ErrInvalid
	}
	var selected *config.AICharacter
	for _, ch := range c.AIMessages.Characters {
		if ch.ID == characterID {
			selected = &ch
			break
		}
	}
	if selected == nil {
		return result, ErrNotFound
	}
	// Validate the saved provider/catalog without requiring chat participation.
	c.AIMessages.KeywordRules = nil
	c.AIMessages.Characters = keywordCatalog([]config.AICharacter{*selected}, request.ImageIDs)
	selected = &c.AIMessages.Characters[0]
	c.AIMessages.HostID = ""
	c.AIMessages.Reactions = nil
	if image != "" {
		var images []config.AIImage
		for _, im := range selected.Images {
			if im.ID == image {
				images = append(images, im)
			}
		}
		if len(images) == 0 {
			return result, ErrInvalid
		}
		selected.Images = images
		c.AIMessages.Characters[0].Images = images
	}
	c.AIMessages.Commands = nil
	c.Features.ExperimentalAIMessages = true
	if err := c.Validate(); err != nil {
		return result, err
	}
	for i, provider := range []config.AIProvider{c.AIMessages.LLM, c.AIMessages.TTS} {
		if s.provider.key(provider, i == 1) == "" {
			return result, &ProviderError{Code: "missing_key"}
		}
	}
	for _, im := range selected.Images {
		if _, err := s.resolve(*selected, im); err != nil {
			return result, err
		}
	}
	ctx, release, err := s.reservePreview(ctx, revision)
	if err != nil {
		return result, err
	}
	defer release()
	stage := "prepare"
	defer func() {
		if failure != nil {
			clog.Warn(ctx, "AI character preview failed", "stage", stage, "error", failure)
		} else {
			clog.Info(ctx, "AI character preview completed", "decision", result.Prepared.InputDecision)
		}
	}()
	clog.Info(ctx, "AI character preview started")
	request.Kind, request.Text = kind, text
	p, _, err := s.llm.Prepare(ctx, c.AIMessages, request)
	if err != nil {
		s.fail(ctx, "", err)
		return result, err
	}
	if err = validateCandidate(p, c.AIMessages, kind); err != nil {
		return result, err
	}
	p.applyEmotionDelivery(c.AIMessages)
	if p.InputDecision != "reject" && p.InputDecision != "skip" {
		if ctx.Err() != nil || revision != configRevision(s.cfg.Snapshot()) {
			return PreviewResult{}, ErrConflict
		}
		stage = "verify"
		verdict, _, verifyErr := s.llm.Verify(ctx, c.AIMessages, request, p)
		if verifyErr != nil {
			s.fail(ctx, "", verifyErr)
			return result, verifyErr
		}
		if !validDecision(verdict.Decision) {
			return result, ErrInvalid
		}
		if verdict.Decision == "reject" || verdict.Decision == "review" && p.InputDecision == "allow" {
			p.InputDecision, p.ReasonCode, p.Reason = verdict.Decision, verdict.ReasonCode, verdict.Reason
		}
	}
	for _, word := range c.AIMessages.Denylist {
		if strings.Contains(strings.ToLower(text+" "+p.DisplayText+" "+p.SpokenText()), strings.ToLower(word)) {
			p.InputDecision, p.ReasonCode, p.Reason = "reject", "denylist", ""
		}
	}
	result.Prepared = p
	if p.InputDecision == "allow" {
		if ctx.Err() != nil || revision != configRevision(s.cfg.Snapshot()) {
			return PreviewResult{}, ErrConflict
		}
		result.Presentation, err = s.presentation(c.AIMessages, p)
		if err != nil {
			return PreviewResult{}, err
		}
		stage = "synthesize"
		result.Audio, err = s.speech.Synthesize(ctx, c.AIMessages, p, result.Presentation.VoiceID)
		if err != nil {
			s.fail(ctx, "", err)
			return PreviewResult{}, err
		}
		if len(result.Audio) > 10<<20 {
			return PreviewResult{}, ErrInvalid
		}
		result.DurationSeconds, err = overlayassets.AudioDurationSeconds(result.Audio)
		if err != nil || result.DurationSeconds <= 0 || result.DurationSeconds > float64(c.AIMessages.Limits.AudioMaxSeconds) {
			return PreviewResult{}, ErrInvalid
		}
		result.AudioMIME = http.DetectContentType(result.Audio)
	}
	if ctx.Err() != nil || revision != configRevision(s.cfg.Snapshot()) {
		return PreviewResult{}, ErrConflict
	}
	return result, nil
}

// PreviewName renders the operator's draft without adding a live job.
func (s *Service) PreviewName(ctx context.Context, text string) (PreviewResult, error) {
	cfg := s.cfg.Snapshot()
	c := cfg.AIMessages
	if !validText(text, 128) || spokenName("", text, text, c.Denylist) == "" {
		return PreviewResult{}, ErrInvalid
	}
	for _, ch := range c.Characters {
		if c.HostID != "" && c.HostID != ch.ID {
			continue
		}
		if s.provider.key(c.TTS, true) == "" {
			return PreviewResult{}, &ProviderError{Code: "missing_key"}
		}
		previewCtx, release, err := s.reservePreview(ctx, configRevision(cfg))
		if err != nil {
			return PreviewResult{}, err
		}
		defer release()
		audio, err := s.speech.Synthesize(previewCtx, c, Prepared{Segments: []Segment{{Text: text, Delivery: "neutral"}}}, ch.VoiceID)
		if err != nil {
			return PreviewResult{}, err
		}
		duration, err := overlayassets.AudioDurationSeconds(audio)
		if err != nil || duration <= 0 || duration > float64(c.Limits.AudioMaxSeconds) || len(audio) > 10<<20 {
			return PreviewResult{}, ErrInvalid
		}
		return PreviewResult{Audio: audio, AudioMIME: http.DetectContentType(audio)}, nil
	}
	return PreviewResult{}, ErrUnavailable
}

func (s *Service) reservePreview(ctx context.Context, revision string) (context.Context, func(), error) {
	s.mu.Lock()
	if ctx.Err() != nil || revision != configRevision(s.cfg.Snapshot()) {
		s.mu.Unlock()
		return ctx, nil, ErrConflict
	}
	if s.active != "" || len(s.queue) > 0 {
		s.mu.Unlock()
		return ctx, nil, ErrConflict
	}
	if s.providerPausedLocked() {
		s.mu.Unlock()
		return ctx, nil, ErrProviderPaused
	}
	if (s.paused != "" && s.paused != "configuration") || s.now().Before(s.backoff) {
		s.mu.Unlock()
		return ctx, nil, ErrUnavailable
	}
	ctx, cancel := context.WithTimeout(ctx, 120*time.Second)
	s.active, s.cancel = "preview", cancel
	s.mu.Unlock()
	return ctx, func() { cancel(); s.mu.Lock(); s.active, s.cancel = "", nil; s.mu.Unlock() }, nil
}
