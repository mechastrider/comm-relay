package aimessage

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

func sceneFixture(t *testing.T) (*Service, *[]map[string]any) {
	t.Helper()
	s, _, frames := fixture(t)
	l := s.SceneLibrary()
	l.Episodes = []config.Episode{{ID: "ep", Title: "Pilot", Scenes: []config.Scene{{ID: "sc", Title: "Intro", Cast: map[string]string{"jake": "secret"}, Cues: []config.Cue{{Kind: "streamer", ID: "opening", Hint: "prompt", Text: "hello"}, {Kind: "line", ID: "reply", Character: "jake", Image: "image", Text: "Welcome"}}}}}}
	require.NoError(t, s.SaveScenes(l))
	return s, frames
}

func TestGenerateTake(t *testing.T) {
	s, frames := sceneFixture(t)
	calls := mockProvider(t, s, "allow")
	l := s.SceneLibrary()
	require.NoError(t, s.GenerateTake(t.Context(), "reply", l.Revision))
	require.Equal(t, 1, *calls)
	require.Empty(t, *frames)
	require.ErrorIs(t, s.SaveScenes(l), ErrConflict)
	l = s.SceneLibrary()
	require.True(t, l.Ready["reply"])
	l.Episodes[0].Scenes[0].Cues[1].Text = "changed"
	require.NoError(t, s.SaveScenes(l))
	require.False(t, s.SceneLibrary().Ready["reply"])
}

func TestSceneWaitPauseAndPartialDiscussion(t *testing.T) {
	s, frames := sceneFixture(t)
	calls := mockProvider(t, s, "allow")
	ctx := t.Context()
	require.ErrorIs(t, s.ControlScene(ctx, "play", "sc", 0), ErrInvalid)
	require.NoError(t, s.GenerateTake(ctx, "reply", s.SceneLibrary().Revision))
	require.NoError(t, s.ControlScene(ctx, "play", "sc", 0))
	require.Equal(t, "waiting", s.SceneStatus().Phase)
	_, err := s.Admit(ctx, "twitch", "a", "b", "test", "hello")
	require.ErrorIs(t, err, ErrUnavailable)
	rev := s.SceneStatus().Revision
	require.NoError(t, s.ControlScene(ctx, "continue", "", rev))
	require.ErrorIs(t, s.ControlScene(ctx, "skip", "", rev), ErrConflict)
	require.NoError(t, s.ControlScene(ctx, "pause", "", s.SceneStatus().Revision))
	require.Equal(t, "paused", s.SceneStatus().Phase)
	require.NoError(t, s.ControlScene(ctx, "discuss", "", s.SceneStatus().Revision))
	require.Len(t, s.show.performed, 1)
	require.Equal(t, "hello", s.show.performed[0].Text)
	require.NotContains(t, fmt.Sprint(*frames), "secret")
	require.NotContains(t, fmt.Sprint(*frames), "prompt")
	require.Equal(t, 1, *calls)
	s.CancelAll(ctx, "new_stream")
	require.Empty(t, s.SceneStatus().ID)
}

func TestSceneContextIsolation(t *testing.T) {
	s, _ := sceneFixture(t)
	ctx := t.Context()
	require.NoError(t, s.ControlScene(ctx, "open", "sc", 0))
	require.Len(t, s.show.performed, 2)
	s.show.scene.Cast["witness"] = "other"
	s.show.remember(&Job{Dialogue: &Dialogue{InScene: true}, Name: "Viewer", OriginalText: "Why?", TargetID: "jake", Prepared: &Prepared{DisplayText: "Because"}})
	facts := s.show.contextFor("witness")
	require.Equal(t, "other", facts["private_knowledge"])
	require.Contains(t, fmt.Sprint(facts["discussion"]), "Because")
	require.NotContains(t, fmt.Sprint(facts), "secret")
	require.NoError(t, s.ControlScene(ctx, "close", "", s.SceneStatus().Revision))
	require.Empty(t, s.show.history)
}

func TestSceneProviderReceivesSharedHistoryOnlyWhileOpen(t *testing.T) {
	s, _ := sceneFixture(t)
	ctx := t.Context()
	s.SetCapture(true)
	require.NoError(t, s.ControlScene(ctx, "open", "sc", 0))
	send := func(id, viewer string) []string {
		t.Helper()
		var inputs []string
		s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
			if strings.Contains(r.URL.Path, "text-to-speech") {
				return response(wave(1)), nil
			}
			var data struct{ Messages []struct{ Content string } }
			require.NoError(t, json.NewDecoder(r.Body).Decode(&data))
			inputs = append(inputs, data.Messages[1].Content)
			if len(inputs) == 1 {
				return response(completion(t, prepared("allow"))), nil
			}
			return response(completion(t, Verdict{Decision: "allow"})), nil
		})}
		j, err := s.AdmitInteraction(ctx, "twitch", id, viewer, viewer, id, "jake")
		require.NoError(t, err)
		s.Player("obs", "register", "")
		s.process(ctx, j.ID)
		s.Player("obs", "ended", j.ID)
		require.Equal(t, "dispatched", s.jobs[j.ID].State)
		// Check the context of every text request, including any optional verification.
		calls := s.jobs[j.ID].Calls
		require.NotEmpty(t, inputs)
		require.Len(t, calls, len(inputs)+1)
		require.Equal(t, "prepare", calls[0].Stage)
		require.Equal(t, "synthesize", calls[len(inputs)].Stage)
		detail, err := s.Detail(ctx, j.ID, true)
		require.NoError(t, err)
		if s.show.ID != "" {
			require.Empty(t, detail.Traces)
		}
		return inputs
	}
	send("first-question", "first")
	for _, input := range send("another-question", "second") {
		require.Contains(t, input, "first-question")
		require.Contains(t, input, "secret")
		require.Contains(t, input, "Welcome")
		require.NotContains(t, input, "prompt")
	}
	require.NoError(t, s.ControlScene(ctx, "close", "", s.SceneStatus().Revision))
	for _, input := range send("ordinary", "second") {
		require.NotContains(t, input, "active_scene")
		require.NotContains(t, input, "another-question")
		require.NotContains(t, input, "secret")
	}
}

func TestStopTerminatesSceneTimer(t *testing.T) {
	s, _ := sceneFixture(t)
	ctx := t.Context()
	mockProvider(t, s, "allow")
	require.NoError(t, s.GenerateTake(ctx, "reply", s.SceneLibrary().Revision))
	require.NoError(t, s.ControlScene(ctx, "play", "sc", 0))
	require.NoError(t, s.ControlScene(ctx, "continue", "", s.SceneStatus().Revision))
	require.NoError(t, s.Stop(ctx))
	require.Empty(t, s.SceneStatus().ID)
	require.Nil(t, s.show.timer)
	require.ErrorIs(t, s.ControlScene(ctx, "play", "sc", s.SceneStatus().Revision), ErrUnavailable)
}

func TestSceneConfigurationStopWhileWaiting(t *testing.T) {
	s, _ := sceneFixture(t)
	ctx := t.Context()
	mockProvider(t, s, "allow")
	require.NoError(t, s.GenerateTake(ctx, "reply", s.SceneLibrary().Revision))
	require.NoError(t, s.ControlScene(ctx, "play", "sc", 0))
	require.NoError(t, s.cfg.Mutate(func(c *config.Config) error { c.AIMessages.Paused = true; return nil }))
	s.Sync(ctx)
	require.Empty(t, s.SceneStatus().ID)
}

func TestEpisodeContinuity(t *testing.T) {
	s, _ := sceneFixture(t)
	ctx := t.Context()
	l := s.SceneLibrary()
	l.Episodes[0].Scenes = append(l.Episodes[0].Scenes, config.Scene{ID: "after", Title: "After", Cast: map[string]string{"jake": "new note"}, Cues: []config.Cue{{ID: "end", Kind: "wait"}}})
	l.Episodes = append(l.Episodes, config.Episode{ID: "other", Title: "Other", Scenes: []config.Scene{{ID: "outside", Title: "Outside"}}})
	require.NoError(t, s.SaveScenes(l))
	act := func(action, id string) {
		t.Helper()
		require.NoError(t, s.ControlScene(ctx, action, id, s.SceneStatus().Revision))
	}
	act("open", "sc")
	s.show.remember(&Job{Dialogue: &Dialogue{InScene: true}, Name: "Pilot", TargetID: "jake", OriginalText: "Plan?", Prepared: &Prepared{DisplayText: "Evacuate"}})
	act("open", "after")
	facts := fmt.Sprint(s.show.contextFor("jake"))
	require.Contains(t, facts, "Evacuate")
	require.Contains(t, facts, "Welcome")
	require.NotContains(t, facts, "secret")
	require.ErrorIs(t, s.ControlScene(ctx, "play", "sc", s.SceneStatus().Revision), ErrInvalid)
	require.Equal(t, "after", s.SceneStatus().ID)
	act("close", "")
	act("open", "outside")
	require.Empty(t, s.show.history)
	require.Empty(t, s.show.performed)
	act("open", "sc")
	require.Len(t, s.show.performed, 2)
	require.Len(t, s.show.history, 1)
	act("reset", "")
	require.Empty(t, s.show.history)
	require.Empty(t, s.show.performed)
	act("open", "sc")
	s.CancelAll(ctx, "new_stream")
	act("open", "after")
	require.Empty(t, s.show.performed)
}

func TestSeekWhilePaused(t *testing.T) {
	s, frames := sceneFixture(t)
	ctx := t.Context()
	mockProvider(t, s, "allow")
	require.NoError(t, s.GenerateTake(ctx, "reply", s.SceneLibrary().Revision))
	for _, action := range []string{"play", "continue", "pause", "previous", "skip"} {
		require.NoError(t, s.ControlScene(ctx, action, "sc", s.SceneStatus().Revision))
	}
	require.Empty(t, s.show.performed)
	require.Equal(t, "paused", s.SceneStatus().Phase)
	require.Nil(t, s.show.timer)
	played := 0
	for _, frame := range *frames {
		if frame["type"] == "alert" {
			played++
		}
	}
	require.Equal(t, 1, played)
}

func TestScriptOnlyCast(t *testing.T) {
	s, _ := sceneFixture(t)
	ctx := t.Context()
	l := s.SceneLibrary()
	l.Episodes[0].Scenes[0].ScriptOnly = []string{"absent"}
	require.Error(t, s.SaveScenes(l))
	l.Episodes[0].Scenes[0].ScriptOnly = []string{"jake"}
	require.NoError(t, s.SaveScenes(l))
	require.NoError(t, s.ControlScene(ctx, "open", "sc", 0))
	require.Empty(t, s.SceneStatus().Cast)
	require.Equal(t, "Welcome", s.show.performed[1].Text)
	_, err := s.AdmitInteraction(ctx, "twitch", "a", "b", "test", "hello", "jake")
	require.ErrorIs(t, err, ErrUnavailable)
}

func TestSceneTakeCompatibilityAndAcceptance(t *testing.T) {
	s, _ := sceneFixture(t)
	cmd, err := s.db.CreateCommand(store.CreateCommandInput{Trigger: "other", Enabled: true, Action: "alert", SplashTemplate: "Other", ImageAsset: "asset_test.png", DurationMs: 5000, SoundVolume: 70})
	require.NoError(t, err)
	calls := mockProvider(t, s, "allow")
	require.NoError(t, s.cfg.Mutate(func(c *config.Config) error {
		ch := &c.AIMessages.Characters[0]
		ch.Images = append(ch.Images, config.AIImage{ID: "other", CommandID: cmd.ID, Delivery: "neutral", VoiceID: ch.VoiceID}, config.AIImage{ID: "radio", Asset: "asset_test.png", VoiceID: "radio", Delivery: "urgent"})
		return nil
	}))
	require.NoError(t, s.GenerateTake(t.Context(), "reply", s.SceneLibrary().Revision))
	l := s.SceneLibrary()
	line := &l.Episodes[0].Scenes[0].Cues[1]
	original := *line
	require.Equal(t, "asset_test.png", l.Portraits[cmd.ID])
	require.Equal(t, fingerprint([]string{"jake", "Welcome", "test_voice", "neutral"}), line.Take)
	line.Image = "other"
	require.NoError(t, s.SaveScenes(l))
	l = s.SceneLibrary()
	require.True(t, l.Ready["reply"])
	require.Equal(t, original.Inputs, l.Episodes[0].Scenes[0].Cues[1].Inputs)
	var queue RecordingQueue
	require.NoError(t, s.addRecordings(&queue, RecordingCommand{Action: "missing", ID: "sc", Revision: l.Revision}))
	require.Empty(t, queue.Items)
	l.Episodes[0].Scenes[0].Cues[1].Image = "radio"
	require.NoError(t, s.SaveScenes(l))
	stale := s.SceneLibrary()
	require.False(t, stale.Ready["reply"])
	require.ErrorIs(t, s.AcceptTake("reply", l.Revision, stale.Sounds["reply"].Expected), ErrConflict)
	require.ErrorIs(t, s.AcceptTake("reply", stale.Revision, original.Take), ErrConflict)
	require.NoError(t, s.AcceptTake("reply", stale.Revision, stale.Sounds["reply"].Expected))
	after := s.SceneLibrary()
	require.Equal(t, stale.EditRevision, after.EditRevision)
	require.True(t, after.Ready["reply"])
	accepted := after.Episodes[0].Scenes[0].Cues[1]
	require.Equal(t, original.Audio, accepted.Audio)
	require.Equal(t, "urgent", accepted.Inputs.Delivery)
	require.Equal(t, "radio", accepted.Inputs.Voice)
	require.Equal(t, 1, *calls)
	require.NoError(t, os.Remove(filepath.Join(s.dir, "asset_test.png")))
	broken := s.SceneLibrary()
	require.True(t, broken.Sounds["reply"].Compatible)
	require.False(t, broken.Ready["reply"])
	require.False(t, broken.Sounds["reply"].Portrait)
	require.NoError(t, os.WriteFile(filepath.Join(s.dir, accepted.Audio), []byte("invalid"), 0600))
	broken.Episodes[0].Scenes[0].Cues[1].Text = "new"
	require.NoError(t, s.SaveScenes(broken))
	broken = s.SceneLibrary()
	require.ErrorIs(t, s.AcceptTake("reply", broken.Revision, broken.Sounds["reply"].Expected), ErrInvalid)
}
