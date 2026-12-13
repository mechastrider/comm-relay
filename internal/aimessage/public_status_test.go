package aimessage

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

func TestPublicStatus_WhenSynthesisFails_ExpectApprovedViewerText(t *testing.T) {
	s, _, _ := fixture(t)
	calls := 0
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		calls++
		if calls == 1 {
			return response(completion(t, prepared("allow"))), nil
		}
		if calls == 2 {
			return response(completion(t, Verdict{Decision: "allow"})), nil
		}
		return &http.Response{StatusCode: 503, Header: make(http.Header), Body: http.NoBody}, nil
	})}
	j, err := s.AdmitInteraction(context.Background(), "twitch", "question", "viewer", "Alice", "Original question", "jake")
	require.NoError(t, err)
	require.Empty(t, s.MessageStatus("twitch", "question").DisplayText)
	s.process(context.Background(), j.ID)
	status := s.MessageStatus("twitch", "question")
	require.Equal(t, "failed", status.State)
	require.Equal(t, "Original question", status.DisplayText)
	require.Equal(t, "Jake", status.CharacterName)
	restored, err := New(s.cfg, s.db, nil)
	require.NoError(t, err)
	require.Equal(t, status.DisplayText, restored.PublishedText("twitch", "question"))
}

func TestStop_WhenRestarted_ExpectPauseAndIntactCommands(t *testing.T) {
	s, cs, _ := fixture(t)
	require.NoError(t, cs.Mutate(func(c *config.Config) error {
		c.AIMessages.Commands = []config.AICommand{{Trigger: "jake", CharacterID: "jake", Enabled: true}}
		return nil
	}))
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Alice", "Hello")
	require.NoError(t, err)
	require.NoError(t, s.Stop(context.Background()))
	require.Equal(t, "canceled", s.jobs[j.ID].State)
	loaded, err := config.Load(cs.Path())
	require.NoError(t, err)
	require.True(t, loaded.AIMessages.Paused)
	require.True(t, loaded.AIMessages.Commands[0].Enabled)
	restarted, err := New(cs, s.db, nil)
	require.NoError(t, err)
	_, err = restarted.Admit(context.Background(), "twitch", "two", "viewer", "Alice", "Hello")
	require.ErrorIs(t, err, ErrUnavailable)
	require.NoError(t, restarted.Resume(context.Background()))
	require.False(t, cs.Snapshot().AIMessages.Paused)
	require.Equal(t, "canceled", restarted.jobs[j.ID].State)
}

func TestPublicStatus_WhenRejected_ExpectNoTextOrPrivateReason(t *testing.T) {
	j := &Job{State: "rejected", OriginalText: "unsafe", PublicText: "unsafe", Reason: "private", Prepared: &Prepared{DisplayText: "unsafe"}}
	data, err := json.Marshal(publicStatus(j))
	require.NoError(t, err)
	require.NotContains(t, string(data), "unsafe")
	require.NotContains(t, string(data), "private")
}

func TestSpeechReadiness_WhenCatalogConflict_ExpectNoPaidAdmission(t *testing.T) {
	s, cs, _ := fixture(t)
	_, err := s.db.CreateCommand(store.CreateCommandInput{Trigger: "m", Enabled: true, Action: store.CommandActionShowLeaderboard, SplashTemplate: "legacy", DurationMs: 1000})
	require.NoError(t, err)
	require.True(t, HasSpeechConflict(s.db))
	require.NoError(t, s.ValidateConfig(cs.Snapshot()))
	require.Equal(t, "trigger_conflict", s.List(context.Background(), "", "", 10).SpeechState)
	_, err = s.Admit(context.Background(), "twitch", "one", "viewer", "Alice", "Hello")
	require.ErrorIs(t, err, ErrUnavailable)
}

func TestForcedCooldownOnlyCreatesOneJob(t *testing.T) {
	s, cs, _ := fixture(t)
	require.NoError(t, cs.Mutate(func(c *config.Config) error { c.AIMessages.Limits.ViewerCooldownSeconds = 60; return nil }))
	ctx := t.Context()
	_, err := s.Admit(ctx, "vk", "one", "viewer", "Viewer", "hello")
	require.NoError(t, err)
	_, err = s.Admit(ctx, "vk", "two", "viewer", "Viewer", "again")
	require.Error(t, err)
	s.ReportAdmission(ctx, "vk", "two", "Viewer", "speech", err)
	_, err = s.ForceInteraction(ctx, "vk", "two", "viewer", "Viewer", "again", "")
	require.NoError(t, err)
	_, err = s.ForceInteraction(ctx, "vk", "two", "viewer", "Viewer", "again", "")
	require.ErrorIs(t, err, ErrConflict)
}
func TestSpokenName(t *testing.T) {
	for _, tc := range []struct{ name, override, want string }{
		{"@Mary_Jane", "", "Mary Jane"}, {"R2-D2", "", "R2-D2"}, {"https://example.com", "", ""}, {"bad_name", "", ""}, {"@Viewer", "Крокер", "Крокер"},
	} {
		require.Equal(t, tc.want, spokenName("youtube", tc.name, tc.override, []string{"bad"}))
	}
}

func TestPronunciationPreviewOnlyCallsSpeechProvider(t *testing.T) {
	s, _, frames := fixture(t)
	calls := mockProvider(t, s, "allow")
	result, err := s.PreviewName(t.Context(), "Крокер")
	require.NoError(t, err)
	require.NotEmpty(t, result.Audio)
	require.Equal(t, 1, *calls)
	require.Empty(t, *frames)
	require.Empty(t, s.List(t.Context(), "", "", 10).Items)
}
