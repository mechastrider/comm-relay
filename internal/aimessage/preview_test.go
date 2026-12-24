package aimessage

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestPreview_IsolatedDecisions(t *testing.T) {
	for _, tc := range []struct {
		decision string
		calls    int
	}{{"allow", 2}, {"review", 1}, {"reject", 1}} {
		t.Run(tc.decision, func(t *testing.T) {
			s, cfg, frames := fixture(t)
			c := cfg.Snapshot()
			c.Features.ExperimentalAIMessages = false
			require.NoError(t, cfg.Replace(c))
			before, err := os.ReadDir(s.dir)
			require.NoError(t, err)
			calls := mockProvider(t, s, tc.decision)
			result, err := s.Preview(context.Background(), "jake", "Hello Jake")
			require.NoError(t, err)
			require.Equal(t, tc.decision, result.Prepared.InputDecision)
			require.Equal(t, tc.calls, *calls)
			require.Equal(t, tc.decision == "allow", len(result.Audio) > 0)
			require.Empty(t, *frames)
			require.Empty(t, s.jobs)
			records, err := s.db.AIRecords(context.Background())
			require.NoError(t, err)
			require.Empty(t, records)
			require.Empty(t, s.queue)
			require.Empty(t, s.cooldowns)
			require.True(t, s.lastAdmission.IsZero())
			require.Empty(t, s.active)
			after, err := os.ReadDir(s.dir)
			require.NoError(t, err)
			require.Equal(t, before, after)
		})
	}
}

func TestPreview_PreflightDoesNotSpend(t *testing.T) {
	s, _, _ := fixture(t)
	calls := mockProvider(t, s, "allow")
	_, err := s.Preview(context.Background(), "missing", "Hello")
	require.ErrorIs(t, err, ErrNotFound)
	_, err = s.Preview(context.Background(), "jake", " ")
	require.ErrorIs(t, err, ErrInvalid)
	s.active = "production"
	_, err = s.Preview(context.Background(), "jake", "Hello")
	require.ErrorIs(t, err, ErrConflict)
	s.active = ""
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	_, err = s.Preview(ctx, "jake", "Hello")
	require.ErrorIs(t, err, ErrConflict)
	require.Zero(t, *calls)
}

func TestPreview_ChangedConfigurationDiscardsCandidate(t *testing.T) {
	s, cfg, frames := fixture(t)
	calls := 0
	s.provider.Client = &http.Client{Transport: transportFunc(func(_ *http.Request) (*http.Response, error) {
		calls++
		c := cfg.Snapshot()
		c.AIMessages.StreamContext = "Changed context"
		require.NoError(t, cfg.Replace(c))
		return response(completion(t, prepared("allow"))), nil
	})}
	result, err := s.Preview(context.Background(), "jake", "Hello")
	require.ErrorIs(t, err, ErrConflict)
	require.Empty(t, result.Audio)
	require.Equal(t, 1, calls)
	require.Empty(t, s.active)
	require.Empty(t, *frames)
}

func TestPreview_ProviderFailureReleasesSlot(t *testing.T) {
	s, _, frames := fixture(t)
	s.provider.Client = &http.Client{Transport: transportFunc(func(_ *http.Request) (*http.Response, error) {
		r := response([]byte(`{"error":"unavailable"}`))
		r.StatusCode = http.StatusServiceUnavailable
		return r, nil
	})}
	_, err := s.Preview(context.Background(), "jake", "Hello")
	require.Error(t, err)
	require.Empty(t, s.active)
	require.Empty(t, *frames)
	require.Empty(t, s.jobs)
}

func TestPreview_CancelDuringProviderWork(t *testing.T) {
	s, _, frames := fixture(t)
	entered := make(chan struct{})
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		close(entered)
		<-r.Context().Done()
		return nil, r.Context().Err()
	})}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan error, 1)
	go func() { _, err := s.Preview(ctx, "jake", "Hello"); done <- err }()
	<-entered
	_, err := s.Preview(context.Background(), "jake", "Another request")
	require.ErrorIs(t, err, ErrConflict)
	cancel()
	require.Error(t, <-done)
	require.Empty(t, s.active)
	require.Empty(t, *frames)
}

func TestPreview_InvalidTargetAndFinalModerationNeverSynthesize(t *testing.T) {
	for _, mode := range []string{"wrong_target", "reject", "review"} {
		t.Run(mode, func(t *testing.T) {
			s, _, frames := fullCheckFixture(t)
			calls := 0
			s.provider.Client = &http.Client{Transport: transportFunc(func(_ *http.Request) (*http.Response, error) {
				calls++
				if calls == 1 {
					p := prepared("allow")
					if mode == "wrong_target" {
						p.CharacterID = "other"
					}
					return response(completion(t, p)), nil
				}
				return response(completion(t, Verdict{Decision: mode})), nil
			})}
			result, err := s.Preview(context.Background(), "jake", "Hello")
			if mode == "wrong_target" {
				require.Error(t, err)
				require.Equal(t, 1, calls)
			} else {
				require.NoError(t, err)
				require.Equal(t, mode, result.Prepared.InputDecision)
				require.Equal(t, 2, calls)
			}
			require.Empty(t, result.Audio)
			require.Empty(t, *frames)
		})
	}
}

func TestGreetingPreviewUsesOnlySyntheticContext(t *testing.T) {
	s, cfg, frames := fixture(t)
	c := cfg.Snapshot()
	c.AIMessages.HostID = "jake"
	require.NoError(t, cfg.Replace(c))
	for _, tc := range []struct {
		sample, familiarity string
		long, enabled       bool
	}{
		{"first", "first_encounter", false, true}, {"regular", "regular", false, true}, {"return", "regular", true, true}, {"return", "", false, false},
	} {
		mockProvider(t, s, "allow")
		transport := s.provider.Client.Transport
		s.provider.Client.Transport = transportFunc(func(r *http.Request) (*http.Response, error) {
			if strings.Contains(r.URL.Path, "chat/completions") {
				body, err := io.ReadAll(r.Body)
				require.NoError(t, err)
				r.Body = io.NopCloser(bytes.NewReader(body))
				var envelope struct{ Messages []struct{ Content string } }
				require.NoError(t, json.Unmarshal(body, &envelope))
				var input map[string]any
				require.NoError(t, json.Unmarshal([]byte(envelope.Messages[len(envelope.Messages)-1].Content), &input))
				require.Equal(t, "Welcome aboard", input["operator_instruction"])
				if tc.enabled {
					require.Equal(t, map[string]any{"familiarity": tc.familiarity, "return_after_long_break": tc.long}, input["viewer_context"])
				} else {
					require.NotContains(t, input, "viewer_context")
				}
			}
			return transport.RoundTrip(r)
		})
		result, err := s.PreviewGreeting(t.Context(), GreetingPreview{Sample: tc.sample, Instruction: "Welcome aboard", UseHistory: tc.enabled})
		require.NoError(t, err)
		require.NotEmpty(t, result.Audio)
	}
	require.Empty(t, *frames)
	require.Empty(t, s.jobs)
	require.Empty(t, s.queue)
}
