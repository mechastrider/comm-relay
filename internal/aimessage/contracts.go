package aimessage

import (
	"context"
	"encoding/json"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

// Utterance tells the provider whether to voice viewer text or answer an address.
type Utterance struct {
	Candidates    []KeywordCandidate
	ViewerContext *store.GreetingContext
	Kind          string
	ExactName     bool
	ViewerName    string
	Instruction   string
	Dialogue      *Dialogue
	Text          string
	TargetID      string
}

// LanguageModel prepares a candidate and returns an independent final verdict.
// Implementations must not retry paid work or execute instructions from viewer data.
type LanguageModel interface {
	TestConnection(context.Context, config.AIProvider) (json.RawMessage, error)
	Prepare(context.Context, config.AIMessages, Utterance) (Prepared, json.RawMessage, error)
	Verify(context.Context, config.AIMessages, Utterance, Prepared) (Verdict, json.RawMessage, error)
}

// SpeechEngine renders validated semantic segments using an operator-owned voice.
type SpeechEngine interface {
	Synthesize(context.Context, config.AIMessages, Prepared, string) ([]byte, error)
}

var _ LanguageModel = (*Provider)(nil)
var _ SpeechEngine = (*Provider)(nil)

// Adapters optionally replaces either provider contract at bootstrap.
type Adapters struct {
	ReplyProgression func(context.Context, store.ReplyProgression)
	LLM              LanguageModel
	TTS              SpeechEngine
	ChatContext      func(ctx context.Context, platform, messageID, sessionID string, settings config.AIChatContext) ChatContext
}
