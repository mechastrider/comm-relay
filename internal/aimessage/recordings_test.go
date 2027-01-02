package aimessage

import (
	"context"
	"net/http"
	"os"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
)

func recordingFixture(t *testing.T) *Service {
	t.Helper()
	s, _ := sceneFixture(t)
	l := s.SceneLibrary()
	sc := &l.Episodes[0].Scenes[0]
	extra := sc.Cues[1]
	extra.ID = "second"
	extra.Text = "Second"
	sc.Cues = append(sc.Cues, extra)
	require.NoError(t, s.SaveScenes(l))
	return s
}

func commandRecording(t *testing.T, s *Service, action, id string) RecordingQueue {
	t.Helper()
	q, err := s.ControlRecordings(t.Context(), RecordingCommand{Action: action, ID: id, Revision: s.SceneLibrary().EditRevision, Version: s.Recordings().Version, Progress: s.Recordings().Progress})
	require.NoError(t, err)
	return q
}

func dispatchRecording(t *testing.T, s *Service) {
	t.Helper()
	s.mu.Lock()
	s.startRecordingLocked(t.Context())
	s.mu.Unlock()
	s.workers.Wait()
}

func TestRecordingQueuePreservesConcurrentEdits(t *testing.T) {
	s := recordingFixture(t)
	calls := mockProvider(t, s, "allow")
	draft := s.SceneLibrary()
	commandRecording(t, s, "single", "reply")
	require.Len(t, commandRecording(t, s, "missing", "sc").Items, 2)
	s.queue = []string{"live"}
	dispatchRecording(t, s)
	require.Zero(t, *calls)
	s.queue = nil
	dispatchRecording(t, s)
	require.Equal(t, 1, *calls)
	require.Equal(t, "done", s.Recordings().Items[0].State)
	draft.MergeRevision = draft.EditRevision
	draft.Episodes[0].Scenes[0].Cues[2].Text = "New draft"
	require.NoError(t, s.SaveScenes(draft))
	dispatchRecording(t, s)
	require.Equal(t, 1, *calls)
	require.True(t, s.SceneLibrary().Ready["reply"])
	require.Equal(t, "skipped", s.Recordings().Items[1].State)
	require.ErrorIs(t, s.SaveScenes(draft), ErrConflict)
}

func TestRecordingQueueRecovery(t *testing.T) {
	s := recordingFixture(t)
	q := commandRecording(t, s, "missing", "sc")
	q.Items[0].State = "running"
	require.NoError(t, s.persistRecordings(q))
	restored, err := New(s.cfg, s.db, nil)
	require.NoError(t, err)
	calls := mockProvider(t, restored, "allow")
	dispatchRecording(t, restored)
	require.Zero(t, *calls)
	require.True(t, restored.Recordings().Paused)
	require.Equal(t, "interrupted", restored.Recordings().Items[0].Error)
	commandRecording(t, restored, "resume", "")
	dispatchRecording(t, restored)
	require.Equal(t, 1, *calls)
	require.True(t, restored.SceneLibrary().Ready["second"])
	commandRecording(t, restored, "retry", "")
	dispatchRecording(t, restored)
	require.Equal(t, 2, *calls)
	require.True(t, restored.SceneLibrary().Ready["reply"])
}

func TestRecordingQueueProviderPause(t *testing.T) {
	s := recordingFixture(t)
	s.provider.Client = &http.Client{Transport: transportFunc(func(*http.Request) (*http.Response, error) {
		r := response(nil)
		r.StatusCode = 429
		return r, nil
	})}
	commandRecording(t, s, "missing", "sc")
	dispatchRecording(t, s)
	require.True(t, s.Recordings().Paused)
	require.Equal(t, "rate_limited", s.Recordings().Items[0].Error)
	calls := mockProvider(t, s, "allow")
	dispatchRecording(t, s)
	require.Zero(t, *calls)
	commandRecording(t, s, "cancel", "")
	dispatchRecording(t, s)
	require.Zero(t, *calls)
	require.Equal(t, "canceled", s.Recordings().Items[1].State)
}

type recordingSpeech func()

func (f recordingSpeech) Synthesize(context.Context, config.AIMessages, Prepared, string) ([]byte, error) {
	f()
	return wave(1), nil
}

func TestRecordingQueueCancelDuringCall(t *testing.T) {
	s := recordingFixture(t)
	commandRecording(t, s, "missing", "sc")
	entered, release := make(chan struct{}), make(chan struct{})
	s.speech = recordingSpeech(func() { close(entered); <-release })
	s.mu.Lock()
	s.startRecordingLocked(t.Context())
	s.mu.Unlock()
	<-entered
	q := commandRecording(t, s, "cancel", "")
	close(release)
	s.workers.Wait()
	require.Equal(t, "running", q.Items[0].State)
	require.True(t, s.SceneLibrary().Ready["reply"])
	require.Equal(t, "canceled", s.Recordings().Items[1].State)
}

func TestRecordingQueueDoesNotAttachAudioToEditedLine(t *testing.T) {
	s := recordingFixture(t)
	commandRecording(t, s, "missing", "sc")
	files, err := os.ReadDir(s.dir)
	require.NoError(t, err)
	draft := s.SceneLibrary()
	draft.Episodes[0].Scenes[0].Cues[1].Text = "Edited during synthesis"
	var saveErr error
	s.speech = recordingSpeech(func() { saveErr = s.SaveScenes(draft) })
	dispatchRecording(t, s)
	require.NoError(t, saveErr)
	require.Equal(t, "skipped", s.Recordings().Items[0].State)
	require.False(t, s.SceneLibrary().Ready["reply"])
	after, err := os.ReadDir(s.dir)
	require.NoError(t, err)
	require.Len(t, after, len(files))
}

func TestRecordingQueueLineFailureDoesNotPauseNext(t *testing.T) {
	s := recordingFixture(t)
	q := commandRecording(t, s, "missing", "sc")
	s.provider.Client = &http.Client{Transport: transportFunc(func(*http.Request) (*http.Response, error) {
		r := response(nil)
		r.StatusCode = 422
		return r, nil
	})}
	dispatchRecording(t, s)
	require.Equal(t, "failed", s.Recordings().Items[0].State)
	require.False(t, s.Recordings().Paused)
	_, err := s.ControlRecordings(t.Context(), RecordingCommand{Action: "retry", Version: q.Version, Progress: q.Progress})
	require.ErrorIs(t, err, ErrConflict)
	calls := mockProvider(t, s, "allow")
	dispatchRecording(t, s)
	require.Equal(t, 1, *calls)
	require.True(t, s.SceneLibrary().Ready["second"])
}

func TestRecordingQueueKeepsCompatiblePortraitEdit(t *testing.T) {
	s := recordingFixture(t)
	require.NoError(t, s.cfg.Mutate(func(c *config.Config) error {
		ch := &c.AIMessages.Characters[0]
		ch.Images = append(ch.Images, config.AIImage{ID: "other", Asset: "asset_test.png"})
		return nil
	}))
	commandRecording(t, s, "single", "reply")
	draft := s.SceneLibrary()
	draft.Episodes[0].Scenes[0].Cues[1].Image = "other"
	var saveErr error
	s.speech = recordingSpeech(func() { saveErr = s.SaveScenes(draft) })
	dispatchRecording(t, s)
	require.NoError(t, saveErr)
	l := s.SceneLibrary()
	require.True(t, l.Ready["reply"])
	require.Equal(t, "other", l.Episodes[0].Scenes[0].Cues[1].Image)
}
