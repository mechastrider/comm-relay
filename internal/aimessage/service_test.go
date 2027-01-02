package aimessage

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/mechastrider/comm-relay/internal/credentials"

	"github.com/muonsoft/clog"
	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

type transportFunc func(*http.Request) (*http.Response, error)

func TestAdmissionDeclineRecordsSafeCause(t *testing.T) {
	s, cs, _ := fixture(t)
	require.NoError(t, cs.Mutate(func(c *config.Config) error {
		c.AIMessages.Limits.ViewerCooldownSeconds = 60
		c.AIMessages.Limits.GlobalIntervalSeconds = 10
		c.AIMessages.Limits.QueueCapacity = 1
		return nil
	}))
	now := time.Now()
	s.now = func() time.Time { return now }
	var logs bytes.Buffer
	ctx := clog.NewContext(t.Context(), slog.New(slog.NewJSONHandler(&logs, nil)))
	_, err := s.Admit(ctx, "twitch", "first", "private-id", "private-name", "private-text")
	require.NoError(t, err)
	check := func(id, viewer, cause string, wait int) {
		t.Helper()
		logs.Reset()
		_, err := s.Admit(ctx, "twitch", id, viewer, "private-name", "private-text")
		require.Error(t, err)
		s.ReportAdmission(ctx, "twitch", id, "private-name", "", err)
		require.Equal(t, cause, s.MessageState("twitch", id))
		var entry map[string]any
		require.NoError(t, json.Unmarshal(logs.Bytes(), &entry))
		require.Equal(t, "INFO", entry["level"])
		require.Equal(t, cause, entry["cause"])
		require.Equal(t, id, entry["message_id"])
		if wait > 0 {
			require.Equal(t, float64(wait), entry["wait_seconds"])
		}
		require.NotContains(t, logs.String(), "private-")
	}
	check("second", "private-id", "viewer_cooldown", 60)
	check("third", "private-other", "global_interval", 10)
	require.Equal(t, now.Add(10*time.Second).UnixMilli(), s.MessageStatus("twitch", "third").CooldownUntil)
	_, forceErr := s.ForceInteraction(ctx, "twitch", "third", "private-other", "private-name", "private-text", "")
	require.ErrorContains(t, forceErr, "queue_full")
	now = now.Add(11 * time.Second)
	check("fourth", "private-other", "queue_full", 0)
	s.backoff = now.Add(3 * time.Second)
	check("fifth", "private-other", "provider_backoff", 3)
}

func (f transportFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func response(body []byte) *http.Response {
	return &http.Response{StatusCode: 200, Header: make(http.Header), Body: io.NopCloser(bytes.NewReader(body))}
}
func completion(t *testing.T, value any) []byte {
	t.Helper()
	content, err := json.Marshal(value)
	require.NoError(t, err)
	out, err := json.Marshal(map[string]any{"choices": []any{map[string]any{"finish_reason": "stop", "message": map[string]string{"content": string(content)}}}, "usage": map[string]int{"total_tokens": 42}})
	require.NoError(t, err)
	return out
}
func wave(seconds int) []byte {
	data := make([]byte, 44+8000*2*seconds)
	copy(data, "RIFF")
	binary.LittleEndian.PutUint32(data[4:], uint32(len(data)-8))
	copy(data[8:], "WAVEfmt ")
	binary.LittleEndian.PutUint32(data[16:], 16)
	binary.LittleEndian.PutUint16(data[20:], 1)
	binary.LittleEndian.PutUint16(data[22:], 1)
	binary.LittleEndian.PutUint32(data[24:], 8000)
	binary.LittleEndian.PutUint32(data[28:], 16000)
	binary.LittleEndian.PutUint16(data[32:], 2)
	binary.LittleEndian.PutUint16(data[34:], 16)
	copy(data[36:], "data")
	binary.LittleEndian.PutUint32(data[40:], uint32(len(data)-44))
	return data
}
func fixture(t *testing.T) (*Service, *config.Store, *[]map[string]any) {
	t.Helper()
	dir := t.TempDir()
	db, err := store.Open(filepath.Join(dir, "test.db"), store.OpenOptions{})
	require.NoError(t, err)
	t.Cleanup(func() { require.NoError(t, db.Close()) })
	cfg := config.Default()
	cfg.Features.ExperimentalAIMessages = true
	cfg.AIMessages.LLM.Model = "test-model"
	cfg.AIMessages.Limits.GlobalIntervalSeconds = 0
	cfg.AIMessages.Limits.ViewerCooldownSeconds = 0
	t.Setenv("OPENAI_API_KEY", "test-key")
	t.Setenv("ELEVENLABS_API_KEY", "test-key")
	require.NoError(t, os.Mkdir(filepath.Join(dir, "overlay-assets"), 0700))
	require.NoError(t, os.WriteFile(filepath.Join(dir, "overlay-assets", "asset_test.png"), []byte("image"), 0600))
	cmd, err := db.CreateCommand(store.CreateCommandInput{Trigger: "fixture", Enabled: true, Action: "alert", SplashTemplate: "fixture", ImageAsset: "asset_test.png", DurationMs: 5000, SoundVolume: 70})
	require.NoError(t, err)
	cfg.AIMessages.Characters = []config.AICharacter{{ID: "jake", Label: "Jake", VoiceID: "test_voice", DefaultDelivery: "neutral", Images: []config.AIImage{{ID: "image", CommandID: cmd.ID}}}}
	cs, err := config.NewStore(filepath.Join(dir, "config.json"), cfg)
	require.NoError(t, err)
	cs.Credentials, err = credentials.Headless("", []string{"llm-api-key=OPENAI_API_KEY", "tts-api-key=ELEVENLABS_API_KEY"})
	require.NoError(t, err)
	require.NoError(t, db.BindProviderKey(credentials.LLM, cfg.AIMessages.LLM.BaseURL))
	require.NoError(t, db.BindProviderKey(credentials.TTS, cfg.AIMessages.TTS.BaseURL))
	frames := []map[string]any{}
	s, err := New(cs, db, func(data []byte) {
		var frame map[string]any
		require.NoError(t, json.Unmarshal(data, &frame))
		if frame["type"] != "ai_message_status" {
			frames = append(frames, frame)
		}
	})
	require.NoError(t, err)
	return s, cs, &frames
}
func prepared(decision string) Prepared {
	return Prepared{DisplayText: "У нас 2 млн C-Bills.", Segments: []Segment{{Text: "У нас два миллиона си-биллов.", Delivery: "neutral"}}, CharacterID: "jake", ImageID: "image", InputDecision: decision, ReasonCode: "test", Reason: "Fixture verdict"}
}
func mockProvider(t *testing.T, s *Service, decision string) *int {
	t.Helper()
	calls := 0
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		calls++
		if strings.Contains(r.URL.Path, "text-to-speech") {
			return response(wave(2)), nil
		}
		if calls == 1 {
			return response(completion(t, prepared(decision))), nil
		}
		return response(completion(t, Verdict{Decision: "allow"})), nil
	})}
	return &calls
}
func TestPipeline_Allowed_ProducesOneValidatedAlert(t *testing.T) {
	s, _, frames := fixture(t)
	calls := mockProvider(t, s, "allow")
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "У нас 2 млн C-Bills.")
	require.NoError(t, err)
	s.process(context.Background(), j.ID)
	page := s.List(context.Background(), "", "", 50)
	require.Equal(t, "dispatched", page.Items[0].State)
	require.Equal(t, 2, *calls)
	require.Len(t, *frames, 1)
	require.Equal(t, "ai_message", (*frames)[0]["source"])
	require.Equal(t, float64(6000), (*frames)[0]["duration_ms"])
	require.FileExists(t, filepath.Join(s.dir, page.Items[0].AudioAsset))
	require.Equal(t, "У нас 2 млн C-Bills.", page.Items[0].Prepared.DisplayText)
	_, err = s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "same")
	require.ErrorIs(t, err, ErrConflict)
	require.Equal(t, 2, *calls)
}
func TestReview_ConcurrentApproval_SynthesizesOnceWithoutRewriting(t *testing.T) {
	s, _, _ := fixture(t)
	calls := mockProvider(t, s, "review")
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	s.queue = nil
	s.process(context.Background(), j.ID)
	pending := s.List(context.Background(), "", "", 10).Items[0]
	require.Equal(t, "review_pending", pending.State)
	require.Equal(t, 1, *calls)
	var wg sync.WaitGroup
	results := make(chan error, 2)
	for range 2 {
		wg.Go(func() { _, e := s.Action(context.Background(), j.ID, pending.Revision, "approve"); results <- e })
	}
	wg.Wait()
	close(results)
	success := 0
	for e := range results {
		if e == nil {
			success++
		} else {
			require.ErrorIs(t, e, ErrConflict)
		}
	}
	require.Equal(t, 1, success)
	s.process(context.Background(), j.ID)
	require.Equal(t, 2, *calls)
	require.Equal(t, pending.Prepared, s.List(context.Background(), "", "", 10).Items[0].Prepared)
}
func TestRejectedInput_NeverSynthesizes(t *testing.T) {
	s, _, frames := fixture(t)
	calls := mockProvider(t, s, "reject")
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	s.process(context.Background(), j.ID)
	require.Equal(t, 1, *calls)
	require.Empty(t, *frames)
	require.Equal(t, "rejected", s.List(context.Background(), "", "", 10).Items[0].State)
}
func TestDisableDuringSynthesis_DiscardsLateResponse(t *testing.T) {
	s, cfg, frames := fixture(t)
	entered := make(chan struct{})
	release := make(chan struct{})
	calls := 0
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		calls++
		if calls == 1 {
			return response(completion(t, prepared("allow"))), nil
		}
		close(entered)
		<-release
		return response(wave(2)), nil
	})}
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	done := make(chan struct{})
	go func() { defer close(done); s.process(context.Background(), j.ID) }()
	<-entered
	require.NoError(t, cfg.Mutate(func(c *config.Config) error { c.AIMessages.Paused = true; return nil }))
	s.Sync(context.Background())
	close(release)
	<-done
	for _, frame := range *frames {
		require.NotEqual(t, "alert", frame["type"])
	}
	require.Equal(t, "canceled", s.List(context.Background(), "", "", 10).Items[0].State)
}
func TestAdmission_BoundsAndExpiredReview(t *testing.T) {
	s, _, _ := fixture(t)
	_, err := s.Admit(context.Background(), "twitch", "long", "viewer", "Viewer", strings.Repeat("я", 301))
	require.ErrorIs(t, err, ErrInvalid)
	calls := mockProvider(t, s, "review")
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", strings.Repeat("я", 300))
	require.NoError(t, err)
	s.process(context.Background(), j.ID)
	pending := s.List(context.Background(), "", "", 10).Items[0]
	s.now = func() time.Time { return pending.ReviewExpiresAt.Add(time.Second) }
	_, err = s.Action(context.Background(), j.ID, pending.Revision, "approve")
	require.ErrorIs(t, err, ErrConflict)
	require.Equal(t, 1, *calls)
}
func TestProviderFailure_NoRetryAndPause(t *testing.T) {
	s, _, frames := fixture(t)
	calls := 0
	s.provider.Client = &http.Client{Transport: transportFunc(func(_ *http.Request) (*http.Response, error) {
		calls++
		r := response([]byte(`{"error":{"code":"insufficient_quota"}}`))
		r.StatusCode = 429
		return r, nil
	})}
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	s.process(context.Background(), j.ID)
	require.Equal(t, 1, calls)
	require.Empty(t, *frames)
	require.Equal(t, "quota_exhausted", s.List(context.Background(), "", "", 10).ServiceState)
}
func TestPrepared_InvalidIDsMarkupAndTruncationFailClosed(t *testing.T) {
	s, _, _ := fixture(t)
	p := prepared("allow")
	p.ImageID = "https://example.com"
	require.ErrorIs(t, validatePrepared(p, s.cfg.Snapshot().AIMessages), ErrInvalid)
	p = prepared("allow")
	p.Segments[0].Text = "[shouts] hi"
	require.ErrorIs(t, validatePrepared(p, s.cfg.Snapshot().AIMessages), ErrInvalid)
	var v Verdict
	require.ErrorIs(t, strictDecode([]byte(`{"decision":"allow","extra":true}`), &v), ErrInvalid)
	require.ErrorIs(t, strictDecode([]byte(`{"decision":`), &v), ErrInvalid)
}
func TestRestart_CancelsInsteadOfReplaying(t *testing.T) {
	s, cfg, _ := fixture(t)
	_, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	restarted, err := New(cfg, s.db, nil)
	require.NoError(t, err)
	require.Equal(t, "canceled", restarted.List(context.Background(), "", "", 10).Items[0].State)
}
func TestParse_ExactOnly(t *testing.T) {
	for _, line := range []string{"!say hello", " !SaY привет ", "!say", "!m hello", " !M привет ", "!m"} {
		_, _, ok := ParseInteraction(line, config.Config{})
		require.True(t, ok)
	}
	for _, line := range []string{"!saying hi", "!mm hi", "!more hi", "x !m hi"} {
		_, _, ok := ParseInteraction(line, config.Config{})
		require.False(t, ok)
	}
}

func TestPrepared_RequiredFieldsAndUsageSanitization(t *testing.T) {
	require.NotNil(t, schemaFailure(json.RawMessage(`{"decision":"allow"}`), objectSchema(map[string]any{"decision": decisionSchema(), "reason": stringSchema()}), ""))
	require.NotNil(t, schemaFailure(json.RawMessage(`{"decision":"allow","reason":null}`), objectSchema(map[string]any{"decision": decisionSchema(), "reason": stringSchema()}), ""))
	require.JSONEq(t, `{"total_tokens":12}`, string(safeUsage(json.RawMessage(`{"total_tokens":12,"secret":"private","cost":"key"}`))))
}
func TestOutputDenylist_StopsBeforeSpeech(t *testing.T) {
	s, cfg, frames := fixture(t)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error { c.AIMessages.Denylist = []string{"си-биллов"}; return nil }))
	calls := mockProvider(t, s, "allow")
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	s.process(context.Background(), j.ID)
	require.Equal(t, 1, *calls)
	require.Equal(t, "rejected", s.List(context.Background(), "", "", 10).Items[0].State)
	for _, frame := range *frames {
		require.NotEqual(t, "alert", frame["type"])
	}
}
func TestRetention_PreservesDedupeAndImportedAssets(t *testing.T) {
	s, _, _ := fixture(t)
	mockProvider(t, s, "allow")
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	s.process(context.Background(), j.ID)
	s.queue = nil
	now := s.now().Add(3 * time.Minute)
	s.now = func() time.Time { return now }
	require.Equal(t, 1, s.ClearHistory(context.Background()))
	require.FileExists(t, filepath.Join(s.dir, "asset_test.png"))
	_, err = s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.ErrorIs(t, err, ErrConflict)
}
func TestStartup_CorruptAIRecordPausesOnlyExperiment(t *testing.T) {
	s, cfg, _ := fixture(t)
	now := time.Now()
	require.NoError(t, s.db.CreateAIRecord(context.Background(), store.AIRecord{ID: "bad", Revision: 1, State: "queued", CreatedAt: now, UpdatedAt: now, Payload: []byte(`{broken`)}, "bad"))
	restarted, err := New(cfg, s.db, nil)
	require.NoError(t, err)
	require.Equal(t, "storage_error", restarted.List(context.Background(), "", "", 10).ServiceState)
	require.ErrorIs(t, restarted.Resume(context.Background()), ErrUnavailable)
}

func TestFinalVerdict_RejectDominatesReview(t *testing.T) {
	s, _, frames := fullCheckFixture(t)
	calls := 0
	s.provider.Client = &http.Client{Transport: transportFunc(func(_ *http.Request) (*http.Response, error) {
		calls++
		if calls == 1 {
			return response(completion(t, prepared("review"))), nil
		}
		return response(completion(t, Verdict{Decision: "reject", ReasonCode: "unsafe", Reason: "Forbidden output"})), nil
	})}
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	s.process(context.Background(), j.ID)
	require.Equal(t, "rejected", s.List(context.Background(), "", "", 10).Items[0].State)
	require.Equal(t, 2, calls)
	require.Empty(t, *frames)
}
func TestOversizedAudio_NeverDispatched(t *testing.T) {
	s, _, frames := fixture(t)
	calls := 0
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		calls++
		if strings.Contains(r.URL.Path, "text-to-speech") {
			return response(wave(31)), nil
		}
		if calls == 1 {
			return response(completion(t, prepared("allow"))), nil
		}
		return response(completion(t, Verdict{Decision: "allow"})), nil
	})}
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	s.process(context.Background(), j.ID)
	require.Equal(t, "audio_duration", s.List(context.Background(), "", "", 10).Items[0].ErrorCode)
	require.Empty(t, *frames)
}
func TestQueueFull_LeavesReviewPending(t *testing.T) {
	s, _, _ := fixture(t)
	mockProvider(t, s, "review")
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	s.queue = nil
	s.process(context.Background(), j.ID)
	pending := s.List(context.Background(), "", "", 10).Items[0]
	for _, id := range []string{"two", "three", "four"} {
		_, err = s.Admit(context.Background(), "twitch", id, id, id, "Test")
		require.NoError(t, err)
	}
	_, err = s.Action(context.Background(), j.ID, pending.Revision, "approve")
	require.ErrorIs(t, err, ErrConflict)
	require.Equal(t, "review_pending", s.jobs[j.ID].State)
}

// This corpus checks routing with fixed verdicts, not a live model's accuracy.
func TestModerationCorpus_DeterministicRouting(t *testing.T) {
	data, err := os.ReadFile("testdata/moderation.json")
	require.NoError(t, err)
	var cases []struct {
		ID       string `json:"id"`
		Text     string `json:"text"`
		Expected string `json:"expected"`
	}
	require.NoError(t, json.Unmarshal(data, &cases))
	require.GreaterOrEqual(t, len(cases), 40)
	for _, tc := range cases {
		t.Run(tc.ID, func(t *testing.T) {
			s, _, frames := fixture(t)
			calls := mockProvider(t, s, tc.Expected)
			j, err := s.Admit(context.Background(), "twitch", tc.ID, "viewer", "Viewer", tc.Text)
			if strings.ContainsRune(tc.Text, '\u200b') {
				require.ErrorIs(t, err, ErrInvalid)
				require.Zero(t, *calls)
				return
			}
			require.NoError(t, err)
			s.process(context.Background(), j.ID)
			state := map[string]string{"allow": "dispatched", "review": "review_pending", "reject": "rejected"}[tc.Expected]
			require.Equal(t, state, s.List(context.Background(), "", "", 10).Items[0].State)
			if tc.Expected != "allow" {
				require.Empty(t, *frames)
			}
		})
	}
}

func TestCooldown_IsConsumedOnlyByAcceptedMessages(t *testing.T) {
	s, cfg, _ := fixture(t)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.Limits.ViewerCooldownSeconds = 60
		c.AIMessages.Limits.GlobalIntervalSeconds = 10
		return nil
	}))
	now := time.Now()
	s.now = func() time.Time { return now }
	_, err := s.Admit(context.Background(), "twitch", "bad", "viewer", "Viewer", "")
	require.ErrorIs(t, err, ErrInvalid)
	_, err = s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	_, err = s.Admit(context.Background(), "twitch", "two", "other", "Other", "Test")
	require.ErrorIs(t, err, ErrConflict)
	now = now.Add(11 * time.Second)
	_, err = s.Admit(context.Background(), "twitch", "three", "viewer", "Viewer", "Test")
	require.ErrorIs(t, err, ErrConflict)
	_, err = s.Admit(context.Background(), "twitch", "four", "other", "Other", "Test")
	require.NoError(t, err)
}
func TestProviderHTTPFailures_NoRetryOrUpstreamSecretExposure(t *testing.T) {
	for _, status := range []int{400, 401, 402, 403, 429, 500} {
		t.Run(http.StatusText(status), func(t *testing.T) {
			s, _, _ := fixture(t)
			calls := 0
			s.provider.Client = &http.Client{Transport: transportFunc(func(_ *http.Request) (*http.Response, error) {
				calls++
				r := response([]byte(`{"error":{"message":"private upstream token"}}`))
				r.StatusCode = status
				r.Header.Set("Retry-After", "999999")
				return r, nil
			})}
			_, _, err := s.provider.Prepare(context.Background(), s.cfg.Snapshot().AIMessages, Utterance{Text: "Test"})
			require.Error(t, err)
			require.NotContains(t, err.Error(), "private")
			require.Equal(t, 1, calls)
			var providerError *ProviderError
			require.ErrorAs(t, err, &providerError)
			if status == 429 {
				require.Equal(t, 5*time.Minute, providerError.RetryAfter)
			}
			if status == 401 || status == 402 || status == 403 {
				require.True(t, providerError.Pause)
			}
		})
	}
}

func TestStartup_MissingKeyPausesAdmissionWithoutFailingApplication(t *testing.T) {
	s, cfg, _ := fixture(t)
	t.Setenv("OPENAI_API_KEY", "")
	restarted, err := New(cfg, s.db, nil)
	require.NoError(t, err)
	require.Equal(t, "llm_not_configured", restarted.List(context.Background(), "", "", 10).ServiceState)
	_, err = restarted.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.ErrorIs(t, err, ErrUnavailable)
}

func TestExplicitProviderTest_QuotaFailureAlsoPausesAdmission(t *testing.T) {
	s, _, frames := fixture(t)
	s.provider.Client = &http.Client{Transport: transportFunc(func(_ *http.Request) (*http.Response, error) {
		r := response([]byte(`{}`))
		r.StatusCode = 402
		return r, nil
	})}
	_, err := s.Test(context.Background(), "llm")
	require.Error(t, err)
	require.Equal(t, "quota_exhausted", s.List(context.Background(), "", "", 10).ServiceState)
	require.Empty(t, *frames)
}

func TestProviderPause_UpdatedKeyWorksButPreviewRequiresResume(t *testing.T) {
	s, _, _ := fixture(t)
	ctx := t.Context()
	s.provider.Client.Transport = transportFunc(func(r *http.Request) (*http.Response, error) {
		if r.Header.Get("xi-api-key") != "" {
			return response(wave(1)), nil
		}
		if r.Header.Get("Authorization") != "Bearer replacement" {
			rejected := response(nil)
			rejected.StatusCode = http.StatusUnauthorized
			return rejected, nil
		}
		return response(completion(t, map[string]string{"status": "ok"})), nil
	})
	_, err := s.Test(ctx, "llm")
	require.Error(t, err)
	t.Setenv("OPENAI_API_KEY", "replacement")
	for _, profile := range []string{"llm", "tts"} {
		result, testErr := s.Test(ctx, profile)
		require.NoError(t, testErr)
		require.Equal(t, true, result["resume_required"])
	}
	calls := mockProvider(t, s, "allow")
	_, err = s.Preview(ctx, "jake", "Hello")
	require.ErrorIs(t, err, ErrProviderPaused)
	require.Zero(t, *calls)
	require.NoError(t, s.Resume(ctx))
	_, err = s.Preview(ctx, "jake", "Hello")
	require.NoError(t, err)
	require.Equal(t, 2, *calls)
}

func TestExplicitProviderTest_AcceptsConnectionAcknowledgement(t *testing.T) {
	s, _, frames := fixture(t)
	calls := 0
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		calls++
		require.Equal(t, "/v1/chat/completions", r.URL.Path)
		return response([]byte(`{"choices":[{"finish_reason":"stop","message":{"content":"{\"status\":\"ok\"}"}}]}`)), nil
	})}

	result, err := s.Test(context.Background(), "llm")

	require.NoError(t, err)
	require.Equal(t, "llm", result["profile"])
	require.Equal(t, 1, calls)
	require.Empty(t, *frames)
}

func TestClearHistory_RemovesRowsImmediatelyButProtectsPlayingAudio(t *testing.T) {
	s, _, _ := fixture(t)
	mockProvider(t, s, "allow")
	j, err := s.Admit(context.Background(), "twitch", "one", "viewer", "Viewer", "Test")
	require.NoError(t, err)
	s.process(context.Background(), j.ID)
	audio := s.List(context.Background(), "", "", 10).Items[0].AudioAsset
	require.Equal(t, 1, s.ClearHistory(context.Background()))
	require.Empty(t, s.List(context.Background(), "", "", 10).Items)
	require.FileExists(t, filepath.Join(s.dir, audio))
	require.True(t, s.Referenced(audio))
}

func TestSynthesize_ModelDeliveryTags(t *testing.T) {
	cfg := config.DefaultAIMessages()
	require.Equal(t, "eleven_v4", cfg.TTS.Model)

	for _, tc := range []struct{ model, text string }{
		{"eleven_v4", "[warmly] Добрый вечер!"},
		{"eleven_v4_turbo", "[warmly] Добрый вечер!"},
		{"eleven_v3", "[warmly] Добрый вечер!"},
		{"eleven_multilingual_v2", "Добрый вечер!"},
	} {
		t.Run(tc.model, func(t *testing.T) {
			cfg.TTS.Model = tc.model
			p := NewProvider()
			p.key = func(config.AIProvider, bool) string { return "test-key" }
			p.Client.Transport = transportFunc(func(r *http.Request) (*http.Response, error) {
				var body map[string]string
				require.NoError(t, json.NewDecoder(r.Body).Decode(&body))
				require.Equal(t, tc.model, body["model_id"])
				require.Equal(t, tc.text, body["text"])
				return response(wave(1)), nil
			})
			_, err := p.Synthesize(t.Context(), cfg, Prepared{Segments: []Segment{{Text: "Добрый вечер!", Delivery: "warm"}}}, "voice")
			require.NoError(t, err)
		})
	}
}

func TestFailedJob_DiagnosticsAndRevisionGuardedRetry(t *testing.T) {
	s, _, frames := fixture(t)
	var logs bytes.Buffer
	ctx := clog.NewContext(context.Background(), slog.New(slog.NewJSONHandler(&logs, nil)))
	j, err := s.Admit(ctx, "twitch", "one", "viewer", "Viewer", "private viewer text")
	require.NoError(t, err)
	s.queue = nil
	s.provider.Client = &http.Client{Transport: transportFunc(func(*http.Request) (*http.Response, error) {
		invalid := prepared("private invalid decision")
		invalid.Reason = "private reason"
		r := response(completion(t, invalid))
		r.Header.Set("X-Request-ID", "req-42")
		return r, nil
	})}
	s.process(ctx, j.ID)
	failed := s.List(ctx, "failed", "", 10).Items[0]
	require.True(t, failed.Retryable)
	require.Equal(t, "preparing", failed.Failure.Stage)
	require.Equal(t, "schema_mismatch", failed.ErrorCode)
	require.Equal(t, "input_decision", failed.Failure.Field)
	require.Equal(t, "invalid_enum", failed.Failure.Rule)
	var entry map[string]any
	require.NoError(t, json.Unmarshal(logs.Bytes(), &entry))
	require.Equal(t, "WARN", entry["level"])
	require.Equal(t, "req-42", entry["request_id"])
	require.Equal(t, float64(200), entry["http_status"])
	require.Equal(t, j.ID, entry["job_id"])
	require.NotContains(t, logs.String(), "private")
	require.NotContains(t, logs.String(), "test-key")
	s.backoff = s.now().Add(time.Minute)
	_, err = s.Action(ctx, j.ID, failed.Revision, "retry")
	require.ErrorIs(t, err, ErrUnavailable)
	s.backoff = time.Time{}
	queued, err := s.Action(ctx, j.ID, failed.Revision, "retry")
	require.NoError(t, err)
	require.Nil(t, queued.Prepared)
	require.Nil(t, queued.Failure)
	_, err = s.Action(ctx, j.ID, failed.Revision, "retry")
	require.ErrorIs(t, err, ErrConflict)
	require.Equal(t, []string{j.ID}, s.queue)
	paid := mockProvider(t, s, "reject")
	s.process(ctx, j.ID)
	require.Equal(t, 1, *paid)
	require.Empty(t, *frames)
	rejected := s.List(ctx, "rejected", "", 1).Items[0]
	_, err = s.Action(ctx, j.ID, rejected.Revision, "retry")
	require.ErrorIs(t, err, ErrConflict)
}

func TestCharacterReplyUsesConfiguredTargetAndSpeaksOnlyTheAnswer(t *testing.T) {
	s, cs, frames := fixture(t)
	require.NoError(t, cs.Mutate(func(c *config.Config) error {
		c.Features.ExperimentalAIMessages = false
		c.AIMessages.Limits.BannerHoldSeconds = 7
		c.AIMessages.Commands = []config.AICommand{{Trigger: "jake", Enabled: true, CharacterID: "jake"}}
		return nil
	}))
	s.Sync(context.Background())
	*frames = nil
	cfg := cs.Snapshot()
	text, id, ok := ParseInteraction("!Jake  угроза слева!", cfg)
	require.True(t, ok)
	require.Equal(t, "jake", id)
	require.Equal(t, "угроза слева!", text)
	_, _, ok = ParseInteraction("!m привет", cfg)
	require.True(t, ok)
	_, _, ok = ParseInteraction("!jake2 test", cfg)
	require.False(t, ok)
	require.Equal(t, "asset_test.png", cfg.AIMessages.Characters[0].Images[0].Asset)
	require.Equal(t, 70, cfg.AIMessages.Characters[0].Images[0].Style.SoundVolume)
	calls := mockProvider(t, s, "allow")
	ctx := context.Background()
	for _, subject := range []string{"", "jake", "another"} {
		_, err := s.db.CreateAchievement(store.CreateAchievementInput{Name: "Character " + subject, Enabled: true, Metric: store.ProgressionMetricCharacterReplyCount, SubjectID: subject, Target: 1})
		require.NoError(t, err)
	}
	var published *store.ReplyProgression
	s.replyProgression = func(_ context.Context, r store.ReplyProgression) { published = &r }
	job, err := s.AdmitInteraction(ctx, "twitch", "m1", "twitch:viewer", "Viewer", text, id)
	require.NoError(t, err)
	s.process(ctx, job.ID)
	require.Equal(t, 2, *calls)
	require.Len(t, *frames, 1)
	require.Contains(t, (*frames)[0]["text"], "угроза слева!\nJake:")
	require.Equal(t, "character_reply", (*frames)[0]["kind"])
	require.Equal(t, float64(9000), (*frames)[0]["duration_ms"])
	require.NotContains(t, s.List(ctx, "", "", 50).Items[0].Prepared.SpokenText(), text)
	require.NotNil(t, published)
	require.Len(t, published.Bundle.Unlocks, 2)
	viewerID, ok := s.db.ViewerIDForIdentity("twitch", "viewer")
	require.True(t, ok)
	require.Equal(t, viewerID, published.ViewerID)
	require.Equal(t, viewerID, s.List(ctx, "", "", 50).Items[0].ViewerID)
	received, err := s.db.ProgressionMetricValue(viewerID, store.ProgressionMetricMessageCount, "")
	require.NoError(t, err)
	require.Zero(t, received)

}

func TestExternalDialogue(t *testing.T) {
	s, cs, frames := fixture(t)
	ctx := t.Context()
	require.NoError(t, cs.Mutate(func(c *config.Config) error {
		c.AIMessages.External.Enabled = true
		c.AIMessages.External.Role = "Commander"
		c.AIMessages.External.HideQuestion = true
		c.AIMessages.Characters[0].External = &config.ExternalCharacter{Enabled: true, VoiceNames: "Jake", Relationship: "Friend"}
		return nil
	}))
	calls := mockProvider(t, s, "allow")
	viewer, err := s.AdmitInteraction(ctx, "twitch", "v", "viewer", "Viewer", "Hello", "jake")
	require.NoError(t, err)
	j, err := s.AdmitExternal(ctx, "one", "jake", "secret question")
	require.NoError(t, err)
	require.Equal(t, []string{j.ID, viewer.ID}, s.queue)
	replay, err := s.AdmitExternal(ctx, "one", "jake", "secret question")
	require.NoError(t, err)
	require.Equal(t, j.ID, replay.ID)
	_, err = s.AdmitExternal(ctx, "one", "jake", "different")
	require.Equal(t, "request_conflict", AdmissionReason(err))
	_, err = s.AdmitExternal(ctx, "two", "jake", "new")
	require.Equal(t, "cooldown", AdmissionReason(err))
	s.process(ctx, j.ID)
	require.Equal(t, 2, *calls)
	require.Equal(t, "dispatched", s.jobs[j.ID].State)
	require.Equal(t, "Friend", s.jobs[j.ID].Dialogue.Relationship)
	require.Empty(t, s.dialogueLocked(&viewer, cs.Snapshot().AIMessages).History)
	require.Len(t, s.dialogueLocked(&j, cs.Snapshot().AIMessages).History, 1)
	data, err := json.Marshal(*frames)
	require.NoError(t, err)
	require.NotContains(t, string(data), "secret question")
	pause := true
	s.ExternalState(&pause)
	_, err = s.AdmitExternal(ctx, "two", "jake", "new")
	require.Equal(t, "external_paused", AdmissionReason(err))
}

func TestExternalPauseKeepsViewerAdmission(t *testing.T) {
	s, cfg, _ := fixture(t)
	ctx := t.Context()
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.External.Enabled = true
		c.AIMessages.Characters[0].External = &config.ExternalCharacter{Enabled: true, VoiceNames: "Jake"}
		return nil
	}))
	paused := true
	s.ExternalState(&paused)
	require.NoError(t, s.Stop(ctx))
	require.NoError(t, s.Resume(ctx))
	_, err := s.AdmitExternal(ctx, "refused", "jake", "question")
	require.Equal(t, "external_paused", AdmissionReason(err))
	viewer, err := s.AdmitInteraction(ctx, "twitch", "v", "viewer", "Viewer", "Hello", "jake")
	require.NoError(t, err)
	paused = false
	s.ExternalState(&paused)
	require.Equal(t, []string{viewer.ID}, s.queue)
	job, err := s.AdmitExternal(ctx, "retry", "jake", "question")
	require.NoError(t, err)
	paused = true
	s.ExternalState(&paused)
	replay, err := s.AdmitExternal(ctx, "retry", "jake", "question")
	require.NoError(t, err)
	require.Equal(t, job.ID, replay.ID)
	require.Len(t, s.queue, 2)
}

func TestConcurrentExternalReplay(t *testing.T) {
	s, cs, _ := fixture(t)
	require.NoError(t, cs.Mutate(func(c *config.Config) error {
		c.AIMessages.External.Enabled = true
		c.AIMessages.Characters[0].External = &config.ExternalCharacter{Enabled: true, VoiceNames: "Jake"}
		return nil
	}))
	var wg sync.WaitGroup
	ids := make([]string, 8)
	errs := make([]error, len(ids))
	for i := range ids {
		wg.Go(func() { j, err := s.AdmitExternal(t.Context(), "shared", "jake", "Hello"); ids[i], errs[i] = j.ID, err })
	}
	wg.Wait()
	require.Len(t, s.queue, 1)
	for i, id := range ids {
		require.NoError(t, errs[i])
		require.Equal(t, s.queue[0], id)
	}
	restarted, err := New(cs, s.db, nil)
	require.NoError(t, err)
	j, err := restarted.AdmitExternal(t.Context(), "shared", "jake", "Hello")
	require.NoError(t, err)
	require.Equal(t, ids[0], j.ID)
	require.Empty(t, restarted.queue)
}

func fullCheckFixture(t *testing.T) (*Service, *config.Store, *[]map[string]any) {
	t.Helper()
	s, cs, frames := fixture(t)
	require.NoError(t, cs.Mutate(func(c *config.Config) error {
		c.AIMessages.SecondaryCheck = true
		c.AIMessages.LLM.Preset = "custom"
		return nil
	}))
	s.Sync(t.Context())
	*frames = nil
	return s, cs, frames
}

func TestProvider_RequestsPlainSpeechAndPreservesReturnedStress(t *testing.T) {
	s, _, _ := fixture(t)
	cfg := s.cfg.Snapshot().AIMessages
	candidate := prepared("allow")
	candidate.DisplayText = "Иван, проверь ещё 2 звена."
	candidate.Segments[0].Text = "Ива́н, прове́рь ещё два звена."
	request := Utterance{Kind: "host_reaction", ViewerName: "Ива́н", ExactName: true, Instruction: "Скажи: прове́рь ещё два звена."}
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		if strings.Contains(r.URL.Path, "text-to-speech") {
			var body struct{ Text string }
			require.NoError(t, json.NewDecoder(r.Body).Decode(&body))
			require.Equal(t, candidate.SpokenText(), body.Text)
			return response(wave(2)), nil
		}
		body, err := io.ReadAll(r.Body)
		require.NoError(t, err)
		require.Contains(t, string(body), "Do not add stress marks yourself")
		require.Contains(t, string(body), "Preserve stress marks supplied by the operator")
		require.Contains(t, string(body), "Expand numbers and abbreviations")
		require.Contains(t, string(body), "ё where pronounced")
		require.NotContains(t, string(body), "U+0301")
		return response(completion(t, candidate)), nil
	})}

	result, _, err := s.provider.Prepare(t.Context(), cfg, request)
	require.NoError(t, err)
	require.Equal(t, candidate.DisplayText, result.DisplayText)
	require.Equal(t, candidate.SpokenText(), result.SpokenText())
	_, err = s.provider.Synthesize(t.Context(), cfg, result, "voice")
	require.NoError(t, err)
}

func TestCharacterAddress_FirstWordOnly(t *testing.T) {
	t.Parallel()
	cfg := config.Default()
	address := &config.ChatAddress{Enabled: true, Names: []string{"Джейк", "Jake", "Призрак"}}
	cfg.AIMessages.Characters = []config.AICharacter{{ID: "pilot", ChatAddress: address}}
	cfg.AIMessages.Commands = []config.AICommand{{Trigger: "jake", CharacterID: "pilot", Enabled: true}}
	for _, line := range []string{"Джейк,как дела?", "ДЖЕЙК! как дела?", "  jake как дела? ", "Призрак: как дела?", "!jake как дела?"} {
		text, id, ok := ParseInteraction(line, *cfg)
		require.True(t, ok, line)
		require.Equal(t, "pilot", id)
		require.Equal(t, "как дела?", text)
	}
	for _, line := range []string{"Джейк", "Джейк, !", "где Джейк?", "Джейка зовут", "Джйек привет", "!Призрак привет", "Джейкоб, привет"} {
		_, _, ok := ParseInteraction(line, *cfg)
		require.False(t, ok, line)
	}
	address.Enabled = false
	_, _, ok := ParseInteraction("Джейк, привет", *cfg)
	require.False(t, ok)
	_, _, ok = ParseInteraction("!jake привет", *cfg)
	require.True(t, ok)
}

func TestSpeechTarget_CharacterAlias(t *testing.T) {
	t.Parallel()
	ai := config.AIMessages{Characters: []config.AICharacter{{ID: "pilot", ChatAddress: &config.ChatAddress{Names: []string{"Джейк", "Призрак"}}}}}
	id, phrase, err := speechTarget(ai, "призрак Привет!")
	require.NoError(t, err)
	require.Equal(t, "pilot", id)
	require.Equal(t, "Привет!", phrase)
}
