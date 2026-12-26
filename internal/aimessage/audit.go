package aimessage

import (
	"context"
	"encoding/json"
	"time"

	"github.com/muonsoft/clog"

	"github.com/mechastrider/comm-relay/internal/config"
)

// CallMetric describes a completed provider attempt, including failures.
type CallMetric struct {
	ServiceTier string          `json:"service_tier,omitempty"`
	Stage       string          `json:"stage"`
	Provider    string          `json:"provider"`
	Model       string          `json:"model"`
	Elapsed     int64           `json:"elapsed_ms"`
	Outcome     string          `json:"outcome"`
	Usage       json.RawMessage `json:"usage,omitempty"`
}
type captureKey struct{}
type callCapture struct {
	enabled     bool
	serviceTier string
	body        json.RawMessage
	meta        responseMeta
	generation  uint64
}

// SetCapture controls detailed recording of subsequent paid job calls.
func (s *Service) SetCapture(enabled bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.capture = enabled
}

func (s *Service) callContext(ctx context.Context) (context.Context, *callCapture) {
	s.mu.Lock()
	defer s.mu.Unlock()
	c := &callCapture{enabled: s.capture, generation: s.captureGeneration}
	return context.WithValue(ctx, captureKey{}, c), c
}
func (s *Service) recordCall(ctx context.Context, id, stage string, p config.AIProvider, start time.Time, usage json.RawMessage, result any, c *callCapture, err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	j := s.jobs[id]
	if j == nil {
		return
	}
	outcome := "ok"
	if err != nil {
		outcome = "failed"
		result = nil
	}
	metric := CallMetric{Stage: stage, Provider: p.Preset, Model: p.Model, Elapsed: s.now().Sub(start).Milliseconds(), Outcome: outcome, Usage: usage}
	if c != nil {
		metric.ServiceTier = c.serviceTier
	}
	j.Calls = append(j.Calls, metric)
	// Cancellation can finish a job while the provider is returning.
	if terminal(j.State) {
		if saveErr := s.saveLocked(context.WithoutCancel(ctx), j); saveErr != nil {
			clog.Errorf(ctx, "save final AI call metric: %w", saveErr)
		}
	}
	if j.Dialogue != nil && j.Dialogue.InScene {
		return
	}
	if c != nil && c.generation == s.captureGeneration && len(c.body) > 0 {
		payload, e := json.Marshal(map[string]any{"stage": stage, "template_version": 1, "http_status": c.meta.Status, "request_id": c.meta.RequestID, "request": c.body, "result": result, "outcome": outcome})
		if e == nil {
			e = s.db.SaveAITrace(context.WithoutCancel(ctx), id, s.now().Add(24*time.Hour).Unix(), string(payload))
		}
		if e != nil {
			clog.Errorf(ctx, "save AI trace: %w", e)
		}
	}
}

// JobDetail contains local operator data fetched only when inspecting a job.
type JobDetail struct {
	Dialogue *Dialogue         `json:"dialogue,omitempty"`
	Calls    []CallMetric      `json:"calls,omitempty"`
	Traces   []json.RawMessage `json:"traces,omitempty"`
}

// Detail returns the operator snapshot and optionally unexpired request traces.
func (s *Service) Detail(ctx context.Context, id string, includeTraces bool) (JobDetail, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	j := s.jobs[id]
	if j == nil {
		return JobDetail{}, ErrNotFound
	}
	detail := JobDetail{Dialogue: j.Dialogue, Calls: append([]CallMetric(nil), j.Calls...)}
	if !includeTraces {
		return detail, nil
	}
	traces, err := s.db.AITraces(ctx, id, s.now().Unix())
	if err != nil {
		return JobDetail{}, err
	}
	detail.Traces = traces
	return detail, nil
}
