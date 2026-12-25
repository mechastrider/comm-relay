package aimessage

import (
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

func TestGreetingReservationAcrossModerationRestartAndDispatch(t *testing.T) {
	s, cfg, _ := fixture(t)
	ctx := t.Context()
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.HostID = "jake"
		c.AIMessages.Limits.QueueCapacity = 12
		c.AIMessages.Reactions = map[string]config.AIReaction{
			"hi":         {Enabled: true, Instruction: "Say hello."},
			"new_viewer": {Enabled: true, Instruction: "Welcome the newcomer."},
		}
		return nil
	}))
	now := time.Now()
	result, err := s.db.ApplyChatMutationResult(store.ChatIdentity{Platform: "twitch", UserID: "viewer", Username: "Alice"}, store.ActivitySettings{}, 0, now)
	require.NoError(t, err)
	viewer, found := s.db.ViewerIDForIdentity("twitch", "viewer")
	require.True(t, found)
	submit := func(id, event string) (Job, error) {
		return s.AdmitReaction(ctx, "twitch", id, viewer, "Alice", "hello", event, result.SessionID)
	}
	var wg sync.WaitGroup
	type outcome struct {
		job Job
		err error
	}
	attempts := make(chan outcome, 2)
	for i, event := range []string{"hi", "new_viewer"} {
		wg.Go(func() { j, e := submit(fmt.Sprint(i), event); attempts <- outcome{j, e} })
	}
	wg.Wait()
	close(attempts)
	var accepted []Job
	for attempt := range attempts {
		if attempt.err == nil {
			accepted = append(accepted, attempt.job)
		} else {
			require.ErrorContains(t, attempt.err, "already_greeted")
		}
	}
	require.Len(t, accepted, 1)
	mockProvider(t, s, "review")
	s.process(ctx, accepted[0].ID)
	require.Equal(t, "review_pending", s.jobs[accepted[0].ID].State)
	_, err = submit("during-review", "hi")
	require.ErrorContains(t, err, "already_greeted")
	s, err = New(cfg, s.db, nil)
	require.NoError(t, err)
	j, err := submit("after-restart", "hi")
	require.NoError(t, err)
	s.finish(ctx, j.ID, "failed", "provider_error")
	j, err = submit("after-failure", "hi")
	require.NoError(t, err)
	mockProvider(t, s, "reject")
	s.process(ctx, j.ID)
	require.Equal(t, "rejected", s.jobs[j.ID].State)
	j, err = submit("after-rejection", "hi")
	require.NoError(t, err)
	mockProvider(t, s, "allow")
	s.Player("app", "register", "")
	s.process(ctx, j.ID)
	s.Player("app", "ended", j.ID)
	require.Equal(t, "dispatched", s.jobs[j.ID].State)
	require.Nil(t, s.jobs[j.ID].Dialogue)
	_, err = s.db.ApplyChatMutationResult(store.ChatIdentity{Platform: "youtube", UserID: "linked", Username: "Alice"}, store.ActivitySettings{}, 0, now)
	require.NoError(t, err)
	linked, found := s.db.ViewerIDForIdentity("youtube", "linked")
	require.True(t, found)
	pending, err := s.AdmitReaction(ctx, "youtube", "linked-hello", linked, "Alice", "hello", "hi", result.SessionID)
	require.NoError(t, err)
	require.NoError(t, s.db.Merge(viewer, linked, 0, now))
	mockProvider(t, s, "allow")
	s.process(ctx, pending.ID)
	require.Equal(t, "canceled", s.jobs[pending.ID].State)
	viewer = linked
	s.ClearHistory(ctx)
	_, err = submit("after-cleanup", "new_viewer")
	require.ErrorContains(t, err, "already_greeted")
	require.NoError(t, s.db.StartSession(now.Add(time.Hour)))
	result.SessionID, err = s.db.CurrentSessionID()
	require.NoError(t, err)
	_, err = submit("next-stream", "hi")
	require.NoError(t, err)
}

func TestNamedSpeechPinsCharacterAndUsesEmotionVoice(t *testing.T) {
	s, cfg, _ := fixture(t)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.Characters[0].Images[0].VoiceID = "alternate"
		c.AIMessages.Characters[0].ChatName = "pilot"
		c.AIMessages.Commands = nil
		return nil
	}))
	ctx := t.Context()
	j, err := s.Admit(ctx, "twitch", "address", "viewer", "Alice", "pILOt   How are you?")
	require.NoError(t, err)
	require.Equal(t, "jake", j.TargetID)
	require.Equal(t, "speech", j.Kind)
	require.Equal(t, "How are you?", j.OriginalText)
	require.Equal(t, policy, generationPolicy(Utterance{Kind: j.Kind, TargetID: j.TargetID}))
	mockProvider(t, s, "allow")
	s.process(ctx, j.ID)
	require.Nil(t, s.jobs[j.ID].Dialogue)
	require.Equal(t, "alternate", s.jobs[j.ID].Presentation.VoiceID)
	_, err = s.Admit(ctx, "twitch", "empty", "viewer", "Alice", "Pilot")
	require.ErrorContains(t, err, "invalid_text")
	j, err = s.Admit(ctx, "twitch", "auto", "viewer", "Alice", "Pilots fly")
	require.NoError(t, err)
	require.Empty(t, j.TargetID)
	require.Equal(t, "Pilots fly", j.OriginalText)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error { c.AIMessages.Characters[0].SpeechDisabled = true; return nil }))
	_, err = s.Admit(ctx, "twitch", "off", "viewer", "Alice", "Pilot hello")
	require.ErrorContains(t, err, "character_not_configured")
}

func TestPromotionVoiceIsBoundToOneLiveBanner(t *testing.T) {
	s, cfg, frames := fixture(t)
	ctx := t.Context()
	require.NoError(t, cfg.Mutate(func(c *config.Config) error { c.AIMessages.HostID = "jake"; return nil }))
	now := time.Now()
	s.now = func() time.Time { return now }
	deadline := now.Add(5 * time.Second)
	j, err := s.AdmitLevelVoice(ctx, "promotion", "viewer", "Alice", "Veteran", deadline)
	require.NoError(t, err)
	mockProvider(t, s, "review")
	s.process(ctx, j.ID)
	require.Equal(t, "review_pending", s.jobs[j.ID].State)
	approved, err := s.Action(ctx, j.ID, s.jobs[j.ID].Revision, "approve")
	require.NoError(t, err)
	require.True(t, approved.ExpiresAt.Equal(deadline))
	s.process(ctx, j.ID)
	require.Equal(t, "dispatched", s.jobs[j.ID].State)
	require.Equal(t, "level_voice", (*frames)[len(*frames)-1]["type"])
	require.Equal(t, "promotion", (*frames)[len(*frames)-1]["event_id"])
	for _, frame := range *frames {
		require.NotEqual(t, "alert", frame["type"])
	}
	now = deadline
	_, err = s.AdmitLevelVoice(ctx, "late", "viewer", "Alice", "Veteran", deadline)
	require.Error(t, err)
}
