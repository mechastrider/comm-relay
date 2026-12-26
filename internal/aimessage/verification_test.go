package aimessage

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
)

func TestVerificationPaths(t *testing.T) {
	for _, tc := range []struct {
		name, primary, choice, fallback, state, stages string
	}{
		{"default", "allow", "", "", "dispatched", "prepare synthesize"},
		{"safe", "allow", "allow", "", "dispatched", "prepare decisions synthesize"},
		{"rate limit", "allow", "rate_limit", "", "review_pending", "prepare decisions"},
		{"ambiguous", "allow", "review", "", "review_pending", "prepare decisions"},
		{"no downgrade", "review", "allow", "", "review_pending", "prepare decisions"},
		{"veto", "review", "reject", "", "rejected", "prepare decisions"},
		{"rejected", "reject", "allow", "", "rejected", "prepare"},
		{"invalid choice", "allow", "unexpected", "allow", "dispatched", "prepare decisions verify_fallback synthesize"},
		{"no fallback", "allow", "no_fallback", "", "review_pending", "prepare decisions"},
		{"both failed", "allow", "refusal", "invalid", "review_pending", "prepare decisions verify_fallback"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s, cs, _ := fixture(t)
			enabled := tc.choice != ""
			if enabled {
				require.NoError(t, cs.Mutate(func(c *config.Config) error {
					c.AIMessages.SecondaryCheck = true
					c.AIMessages.LLM.DecisionsModel = "custom-decisions"
					c.AIMessages.LLM.DisableDecisionsFallback = tc.choice == "no_fallback"
					c.AIMessages.LLM.ServiceTier = "fast"
					c.AIMessages.LLM.ReasoningEffort = "low"
					return nil
				}))
				s.Sync(t.Context())
			}
			first := true
			s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
				var body map[string]any
				require.NoError(t, json.NewDecoder(r.Body).Decode(&body))
				if enabled && strings.HasSuffix(r.URL.Path, "/chat/completions") {
					require.Equal(t, "fast", body["service_tier"])
					require.Equal(t, "low", body["reasoning_effort"])
				} else {
					require.NotContains(t, body, "service_tier")
					require.NotContains(t, body, "reasoning_effort")
				}
				if first {
					first = false
					require.Contains(t, body["messages"].([]any)[0].(map[string]any)["content"], primaryCheck)
					data := strings.Replace(string(completion(t, prepared(tc.primary))), `"usage":{"total_tokens":42}`, `"service_tier":"priority","usage":{"prompt_tokens_details":{"cached_tokens":7},"completion_tokens_details":{"reasoning_tokens":8},"private":"secret"}`, 1)
					return response([]byte(data)), nil
				}
				if r.URL.Path == "/v1/decisions" {
					require.Equal(t, "custom-decisions", body["model"])
					require.Len(t, body["questions"], 1)
					require.Contains(t, body["input"], "Original")
					require.Contains(t, body["input"], prepared(tc.primary).SpokenText())
					if tc.choice == "rate_limit" {
						res := response([]byte("{}"))
						res.StatusCode = http.StatusTooManyRequests
						return res, nil
					}
					if tc.choice == "refusal" {
						return response([]byte(`{"answers":[{"name":"moderation","type":"refusal"}]}`)), nil
					}
					return response([]byte(`{"answers":[{"name":"moderation","type":"choice","choice":"` + tc.choice + `"}]}`)), nil
				}
				if strings.Contains(r.URL.Path, "text-to-speech") {
					return response(wave(2)), nil
				}
				require.NotEmpty(t, tc.fallback)
				return response(completion(t, Verdict{Decision: tc.fallback})), nil
			})}
			j, err := s.Admit(t.Context(), "twitch", "id", "viewer", "Viewer", "Original")
			require.NoError(t, err)
			s.process(t.Context(), j.ID)
			job := s.jobs[j.ID]
			require.Equal(t, tc.state, job.State)
			var stages []string
			for _, call := range job.Calls {
				stages = append(stages, call.Stage)
				if call.Stage == "decisions" {
					require.Equal(t, "custom-decisions", call.Model)
				}
			}
			require.Equal(t, strings.Fields(tc.stages), stages)
			require.Equal(t, "priority", job.Calls[0].ServiceTier)
			require.JSONEq(t, `{"cached_tokens":7,"reasoning_tokens":8}`, string(job.Calls[0].Usage))
			if tc.choice == "rate_limit" {
				require.True(t, s.backoff.After(s.now()))
			}
			if tc.fallback == "invalid" || tc.choice == "rate_limit" || tc.choice == "no_fallback" {
				require.Equal(t, "verification_unavailable", job.ReasonCode)
			}
		})
	}
}

func TestPreviewVerificationFailure(t *testing.T) {
	for _, changeSettings := range []bool{false, true} {
		t.Run(map[bool]string{false: "manual review", true: "cancel before fallback"}[changeSettings], func(t *testing.T) {
			s, cs, frames := fixture(t)
			require.NoError(t, cs.Mutate(func(c *config.Config) error { c.AIMessages.SecondaryCheck = true; return nil }))
			s.Sync(t.Context())
			*frames = nil
			calls := 0
			s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
				calls++
				if calls == 1 {
					return response(completion(t, prepared("allow"))), nil
				}
				if calls == 2 {
					require.Equal(t, "/v1/decisions", r.URL.Path)
					if changeSettings {
						require.NoError(t, cs.Mutate(func(c *config.Config) error { c.AIMessages.SecondaryCheck = false; return nil }))
					}
				} else {
					require.Equal(t, "/v1/chat/completions", r.URL.Path)
				}
				return response([]byte("{}")), nil
			})}
			result, err := s.Preview(t.Context(), "jake", "Hello")
			if changeSettings {
				require.ErrorIs(t, err, ErrConflict)
				require.Equal(t, 2, calls)
			} else {
				require.NoError(t, err)
				require.Equal(t, 3, calls)
				require.Equal(t, "review", result.Prepared.InputDecision)
			}
			require.Empty(t, result.Audio)
			require.Empty(t, s.jobs)
			require.Empty(t, *frames)
		})
	}
}

func TestDecisionsConnection(t *testing.T) {
	for _, tc := range []struct {
		name, model, expected string
		status                int
	}{
		{"default", "", "gpt-6-luna", 200},
		{"override", " other-model ", "other-model", 200},
		{"no fallback", "unavailable", "unavailable", 403},
		{"custom endpoint", "", "", 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s, cs, frames := fixture(t)
			require.NoError(t, cs.Mutate(func(c *config.Config) error {
				c.AIMessages.StreamContext = "private stream"
				c.AIMessages.LLM.DecisionsModel = tc.model
				if tc.status == 0 {
					c.AIMessages.LLM.BaseURL = "https://other.invalid/v1"
				}
				return nil
			}))
			s.Sync(t.Context())
			*frames = nil
			calls := 0
			s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
				calls++
				require.Equal(t, "https://api.openai.com/v1/decisions", r.URL.String())
				require.Equal(t, "Bearer test-key", r.Header.Get("Authorization"))
				var body map[string]any
				require.NoError(t, json.NewDecoder(r.Body).Decode(&body))
				require.Equal(t, tc.expected, body["model"])
				require.JSONEq(t, `{"original":"Hello.","display_text":"Hello.","spoken_text":"Hello.","stream_context":""}`, body["input"].(string))
				res := response([]byte(`{"answers":[{"name":"moderation","type":"choice","choice":"allow"}]}`))
				res.StatusCode = tc.status
				return res, nil
			})}
			result, err := s.Test(t.Context(), "decisions")
			switch tc.status {
			case 0:
				require.ErrorIs(t, err, ErrInvalid)
				require.Zero(t, calls)
			case 403:
				require.Error(t, err)
				require.Equal(t, 1, calls)
				require.Empty(t, s.paused)
			default:
				require.NoError(t, err)
				require.Equal(t, 1, calls)
				require.Equal(t, tc.expected, result["model"])
				require.Contains(t, result, "elapsed_ms")
			}
			require.Empty(t, *frames)
			require.Empty(t, s.jobs)
			require.Empty(t, s.active)
		})
	}
}
