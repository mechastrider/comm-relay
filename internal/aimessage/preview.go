package aimessage

import (
	"context"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/muonsoft/clog"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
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
func (s *Service) Preview(ctx context.Context, characterID, text string) (result PreviewResult, failure error) {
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
	c.AIMessages.Characters = []config.AICharacter{*selected}
	c.AIMessages.Commands = nil
	c.Features.ExperimentalAIMessages = true
	if err := c.Validate(); err != nil {
		return result, err
	}
	for _, provider := range []config.AIProvider{c.AIMessages.LLM, c.AIMessages.TTS} {
		if os.Getenv(provider.APIKeyEnv) == "" {
			return result, &ProviderError{Code: "missing_key"}
		}
	}
	for _, im := range selected.Images {
		if _, err := s.resolve(*selected, im); err != nil {
			return result, err
		}
	}
	s.mu.Lock()
	if ctx.Err() != nil || revision != configRevision(s.cfg.Snapshot()) {
		s.mu.Unlock()
		return result, ErrConflict
	}
	if s.active != "" || len(s.queue) > 0 {
		s.mu.Unlock()
		return result, ErrConflict
	}
	if (s.paused != "" && s.paused != "configuration") || s.now().Before(s.backoff) {
		s.mu.Unlock()
		return result, ErrUnavailable
	}
	ctx, cancel := context.WithTimeout(ctx, 120*time.Second)
	s.active, s.cancel = "preview", cancel
	s.mu.Unlock()
	stage := "prepare"
	defer func() {
		cancel()
		s.mu.Lock()
		s.active, s.cancel = "", nil
		s.mu.Unlock()
		if failure != nil {
			clog.Warn(ctx, "AI character preview failed", "stage", stage, "error", failure)
		} else {
			clog.Info(ctx, "AI character preview completed", "decision", result.Prepared.InputDecision)
		}
	}()
	clog.Info(ctx, "AI character preview started")
	request := Utterance{Text: text, TargetID: characterID}
	p, _, err := s.llm.Prepare(ctx, c.AIMessages, request)
	if err != nil {
		s.fail(ctx, "", err)
		return result, err
	}
	if err = validatePrepared(p, c.AIMessages); err != nil {
		return result, err
	}
	if p.InputDecision != "reject" {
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
