package aimessage

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
)

func TestDialogueWindow(t *testing.T) {
	j := Job{Kind: "character_reply", ViewerID: "a", SessionID: "s", TargetID: "jake"}
	s := Service{jobs: map[string]*Job{}}
	for i, id := range []string{"old", "second", "third", "latest", "stranger", "pending", "legacy", "other", "prior", "say"} {
		prior := j
		prior.ID = id
		prior.State = "dispatched"
		prior.OriginalText = id
		prior.Prepared = &Prepared{DisplayText: "reply"}
		prior.UpdatedAt = time.Unix(int64(i), 0)
		switch id {
		case "stranger":
			prior.ViewerID = "b"
		case "pending":
			prior.State = "review_pending"
		case "legacy":
			prior.SessionID = ""
		case "other":
			prior.TargetID = "mason"
		case "prior":
			prior.SessionID = "previous"
		case "say":
			prior.TargetID = ""
		}
		s.jobs[id] = &prior
	}
	cfg := config.DefaultAIMessages()
	d := s.dialogueLocked(&j, cfg)
	require.Equal(t, []Exchange{{"second", "reply"}, {"third", "reply"}, {"latest", "reply"}}, d.History)
	cfg.ChatContext.DialoguePairs = 4
	require.Len(t, s.dialogueLocked(&j, cfg).History, 4)
	s.jobs["third"].Prepared.DisplayText = strings.Repeat("я", 2000)
	require.Equal(t, []Exchange{{"latest", "reply"}}, s.dialogueLocked(&j, cfg).History)
	cfg.ChatContext.DialogueBytes = 5000
	require.Len(t, s.dialogueLocked(&j, cfg).History, 4)
	cfg.ChatContext.DialoguePairs = 0
	require.Empty(t, s.dialogueLocked(&j, cfg).History)
}

func TestCharacterCallsUseAuditedConversation(t *testing.T) {
	s, cfg, _ := fullCheckFixture(t)
	ctx := t.Context()
	send := func(s *Service, id string) Job {
		t.Helper()
		mockProvider(t, s, "allow")
		j, err := s.AdmitInteraction(ctx, "twitch", id, "viewer", "Viewer", id, "jake")
		require.NoError(t, err)
		s.process(ctx, j.ID)
		require.Equal(t, "dispatched", s.jobs[j.ID].State)
		return j
	}
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.Dictionaries = []config.Dictionary{{ID: "mechs", Name: "Mechs", Enabled: true}}
		c.AIMessages.Articles = []config.DictionaryArticle{{ID: "mad", DictionaryID: "mechs", Title: "Marauder", Text: "Field reference"}}
		return nil
	}))
	first := send(s, "Marauder?")
	quote := ChatLine{Author: "Other viewer", Text: "Meeting at the north gate."}
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.ChatContext.TwitchQuote = true
		return nil
	}))
	restored, err := New(cfg, s.db, nil, Adapters{
		ChatContext: func(_ context.Context, _, _, _ string, settings config.AIChatContext) ChatContext {
			if settings.TwitchQuote {
				return ChatContext{Quote: &quote}
			}
			return ChatContext{}
		},
	})
	require.NoError(t, err)
	beforeCapture, err := restored.Detail(ctx, first.ID, true)
	require.NoError(t, err)
	require.Empty(t, beforeCapture.Traces)
	restored.SetCapture(true)
	next := send(restored, "Why?")
	d, err := restored.Detail(ctx, next.ID, true)
	require.NoError(t, err)
	require.Len(t, d.Dialogue.References, 1)
	require.Equal(t, "", d.Dialogue.References[0].Match)
	history := d.Dialogue.History
	require.Equal(t, []Exchange{{first.OriginalText, prepared("allow").DisplayText}}, history)
	require.Equal(t, &quote, d.Dialogue.Chat.Quote)
	traces := d.Traces
	require.Len(t, traces, 3)
	for _, trace := range traces[:2] {
		var recorded struct {
			Request struct{ Messages []struct{ Content string } }
		}
		require.NoError(t, json.Unmarshal(trace, &recorded))
		var input struct {
			History    []Exchange
			References []Reference `json:"lore_references"`
			Quote      *ChatLine   `json:"quoted_chat_message"`
		}
		require.NoError(t, json.Unmarshal([]byte(recorded.Request.Messages[1].Content), &input))
		require.Equal(t, history, input.History)
		require.Equal(t, d.Dialogue.References, input.References)
		require.Equal(t, &quote, input.Quote)
	}
	require.Len(t, d.Calls, 3)
	for _, trace := range traces {
		require.NotContains(t, string(trace), "test-key")
	}
	future := time.Now().Add(25 * time.Hour)
	restored.now = func() time.Time { return future }
	aged, err := restored.Detail(ctx, next.ID, true)
	require.NoError(t, err)
	require.Empty(t, aged.Traces)
	require.Equal(t, history, aged.Dialogue.History)
	require.NoError(t, restored.db.StartSession(future))
	restarted := send(restored, "New stream?")
	detail, err := restored.Detail(ctx, restarted.ID, true)
	require.NoError(t, err)
	require.Empty(t, detail.Dialogue.History)
	require.Empty(t, detail.Dialogue.References)
	restored.ClearHistory(ctx)
	_, err = restored.Detail(ctx, next.ID, true)
	require.ErrorIs(t, err, ErrNotFound)
}
