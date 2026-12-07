package aimessage

import (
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
	d := s.dialogueLocked(&j, config.AIMessages{})
	require.Equal(t, []Exchange{{"second", "reply"}, {"third", "reply"}, {"latest", "reply"}}, d.History)
	s.jobs["third"].Prepared.DisplayText = strings.Repeat("я", 2000)
	require.Equal(t, []Exchange{{"latest", "reply"}}, s.dialogueLocked(&j, config.AIMessages{}).History)
}

func TestCharacterCallsUseAuditedConversation(t *testing.T) {
	s, cfg, _ := fixture(t)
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
	first := send(s, "Where?")
	restored, err := New(cfg, s.db, nil)
	require.NoError(t, err)
	beforeCapture, err := restored.Detail(ctx, first.ID, true)
	require.NoError(t, err)
	require.Empty(t, beforeCapture.Traces)
	restored.SetCapture(true)
	next := send(restored, "Why?")
	d, err := restored.Detail(ctx, next.ID, true)
	require.NoError(t, err)
	history := d.Dialogue.History
	require.Equal(t, []Exchange{{first.OriginalText, prepared("allow").DisplayText}}, history)
	traces := d.Traces
	require.Len(t, traces, 3)
	for _, trace := range traces[:2] {
		var recorded struct {
			Request struct{ Messages []struct{ Content string } }
		}
		require.NoError(t, json.Unmarshal(trace, &recorded))
		var input struct{ History []Exchange }
		require.NoError(t, json.Unmarshal([]byte(recorded.Request.Messages[1].Content), &input))
		require.Equal(t, history, input.History)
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
	restored.ClearHistory(ctx)
	_, err = restored.Detail(ctx, next.ID, true)
	require.ErrorIs(t, err, ErrNotFound)
}
