package aimessage

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
)

func TestPlaybackWaitsForParticipatingPlayers(t *testing.T) {
	s, _, _ := fixture(t)
	now := time.Now()
	s.now = func() time.Time { return now }
	s.Player("obs", "register", "")
	s.Player("monitor", "register", "")
	j := &Job{ID: "one", Streamer: true, AudioDurationMS: 2000, State: "dispatched"}
	s.jobs[j.ID] = j
	s.trackLocked(j)
	s.Player("obs", "started", j.ID)
	s.Player("obs", "ended", j.ID)
	s.Player("obs", "ended", j.ID)
	s.Player("monitor", "ended", "other")
	require.Equal(t, j.ID, s.voice.playing.id)
	s.Player("monitor", "off", "")
	require.Empty(t, s.voice.playing.id)
	require.Equal(t, now.Add(3*time.Second), s.voice.until)
	s.updateVoiceLocked()
	require.True(t, s.voice.holding)
	now = now.Add(3 * time.Second)
	s.updateVoiceLocked()
	require.False(t, s.voice.holding)
}

func TestDrainReviewAndTransition(t *testing.T) {
	s, _ := sceneFixture(t)
	ctx := t.Context()
	require.NoError(t, s.ControlScene(ctx, "open", "sc", 0))
	j, err := s.AdmitInteraction(ctx, "twitch", "a", "viewer", "Viewer", "Hello", "jake")
	require.NoError(t, err)
	mockProvider(t, s, "review")
	s.process(ctx, j.ID)
	st := s.SceneStatus()
	require.Equal(t, 1, st.Reviews)
	require.ErrorIs(t, s.ControlScene(ctx, "close", "", st.Revision), ErrConflict)
	require.NoError(t, s.Transition(ctx, "close", "", st.Revision, "wait"))
	require.Equal(t, "draining", s.SceneStatus().Phase)
	_, err = s.AdmitInteraction(ctx, "twitch", "b", "viewer", "Viewer", "Hello", "jake")
	require.Equal(t, "scene_closing", AdmissionReason(err))
	s.finishTransitionLocked(ctx)
	require.Equal(t, "sc", s.SceneStatus().ID)
	_, err = s.Action(ctx, j.ID, s.jobs[j.ID].Revision, "reject")
	require.NoError(t, err)
	s.finishTransitionLocked(ctx)
	require.Empty(t, s.SceneStatus().ID)
}

func TestModerationAndStress(t *testing.T) {
	s, _, _ := fixture(t)
	calls := mockProvider(t, s, "allow")
	result, err := s.PreviewMode(t.Context(), "jake", "Какого чёрта?", "moderation", "")
	require.NoError(t, err)
	require.Empty(t, result.Audio)
	require.Equal(t, 1, *calls)
	require.Contains(t, moderation(config.AIMessages{}), "какого чёрта")
	require.Contains(t, moderation(config.AIMessages{Moderation: config.ModerationSettings{Profile: "adult_no_obscenity"}}), "military")
	require.Equal(t, "войска", unaccented("Во́йска"))
	require.Equal(t, "войска", unaccented("войска́"))
}

func TestKeywordRangesUseBrowserOffsets(t *testing.T) {
	match := ParsePhraseMessage("🙂 Джейк, привет! Джейк").Match([][]string{{"джейк привет"}}, false)
	require.NotNil(t, match)
	require.Equal(t, [][2]int{{3, 16}}, match.Ranges)
}

func TestDialogueParallelAndNoLostViewerReply(t *testing.T) {
	s, cfg, _ := fixture(t)
	ctx := t.Context()
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.Limits.QueueCapacity = 1
		c.AIMessages.External = config.ExternalDialogue{Enabled: true, Name: "Host", Hourly: 60}
		c.AIMessages.Characters[0].External = &config.ExternalCharacter{Enabled: true, VoiceNames: "Jake"}
		return nil
	}))
	s.Sync(ctx)
	viewer, err := s.AdmitInteraction(ctx, "twitch", "a", "viewer", "Viewer", "Hello", "jake")
	require.NoError(t, err)
	host, err := s.AdmitExternal(ctx, "host-1", "jake", "Orders?")
	require.NoError(t, err)
	entered := make(chan struct{}, 2)
	proceed := make(chan struct{})
	result := completion(t, prepared("allow"))
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		if strings.Contains(r.URL.Path, "text-to-speech") {
			return response(wave(2)), nil
		}
		entered <- struct{}{}
		select {
		case <-proceed:
			return response(result), nil
		case <-r.Context().Done():
			return nil, r.Context().Err()
		}
	})}
	s.Player("obs", "register", "")
	s.mu.Lock()
	s.scheduleLocked(ctx)
	s.mu.Unlock()
	defer s.workers.Wait()
	for range 2 {
		select {
		case <-entered:
		case <-time.After(5 * time.Second):
			close(proceed)
			t.Fatal("both lanes must be active")
		}
	}
	close(proceed)
	s.workers.Wait()
	require.Equal(t, "dispatched", s.jobs[host.ID].State)
	require.Equal(t, "ready", s.jobs[viewer.ID].State)
	s.Player("obs", "ended", host.ID)
	s.updateVoiceLocked()
	require.True(t, s.voice.holding)
	now := time.Now().Add(4 * time.Second)
	s.now = func() time.Time { return now }
	s.updateVoiceLocked()
	s.dispatchNextLocked(ctx)
	require.Equal(t, "dispatched", s.jobs[viewer.ID].State)
}
