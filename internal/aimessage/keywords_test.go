package aimessage

import (
	"net/http"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
)

func TestKeywordMatching(t *testing.T) {
	rules := []config.KeywordRule{
		{ID: "age", Enabled: true, AllowTypo: true, Groups: [][]string{{"джейк", "джейку"}, {"возраст", "сколько лет"}}},
		{ID: "rom", Enabled: true, AllowTypo: true, Groups: [][]string{{"товарищ майор"}}},
		{ID: "bye", Enabled: true, AllowTypo: true, Groups: [][]string{{"пока", "я пошёл"}}},
	}
	for text, want := range map[string]string{"Сколько лет, Джйек?": "age", "Джейк, привет": "", "Товарищ, маойр!": "rom", "товариш маойр": "", "я пошел": "bye", "ПОКА!": "bye", "показывай": "", "пора": "", "!say пока": ""} {
		require.Equal(t, want, MatchKeywords(text, rules).RuleID, text)
	}
	rules = append(rules, config.KeywordRule{ID: "second", Enabled: true, AllowTypo: true, Groups: rules[1].Groups})
	require.Empty(t, MatchKeywords("товарищ маойр", rules).RuleID)
	require.Equal(t, "rom", MatchKeywords("Товарищ майор", rules).RuleID)
	require.Equal(t, "bye", MatchKeywords("Товарищ маойр, пока", rules).RuleID)
}

func TestKeywordSilenceConsumesOneCallAndKeepsExplicitRequestAvailable(t *testing.T) {
	s, cfg, frames := fixture(t)
	rule := config.KeywordRule{ID: "bye", Name: "Farewell", CharacterID: "jake", Enabled: true, Groups: [][]string{{"пока"}}, Instruction: "Only when leaving."}
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.KeywordRules = []config.KeywordRule{rule}
		c.AIMessages.Limits.QueueCapacity = 1
		return nil
	}))
	s.Sync(t.Context())
	*frames = nil
	j, err := s.AdmitKeyword(t.Context(), "twitch", "a", "viewer", "Viewer", "Пока слушаю", "bye", "")
	require.NoError(t, err)
	_, err = s.AdmitKeyword(t.Context(), "twitch", "b", "other", "Other", "пока", "bye", "")
	require.ErrorContains(t, err, "keyword_busy")
	direct, err := s.AdmitInteraction(t.Context(), "twitch", "c", "viewer", "Viewer", "Hello", "jake")
	require.NoError(t, err)
	require.Equal(t, direct.ID, s.queue[0])
	calls := 0
	s.provider.Client = &http.Client{Transport: transportFunc(func(*http.Request) (*http.Response, error) {
		calls++
		return response(completion(t, Prepared{InputDecision: "skip", Segments: []Segment{}})), nil
	})}
	s.process(t.Context(), j.ID)
	require.Equal(t, "skipped", s.jobs[j.ID].State)
	require.Equal(t, 1, calls)
	require.Empty(t, *frames)
	_, err = s.AdmitKeyword(t.Context(), "twitch", "d", "other", "Other", "пока", "bye", "")
	require.ErrorContains(t, err, "keyword_limit")
}

func TestKeywordRehearsalAndReviewedLiveResponse(t *testing.T) {
	s, cfg, frames := fixture(t)
	rule := config.KeywordRule{ID: "bye", Name: "Farewell", CharacterID: "jake", ImageIDs: []string{"image"}, Groups: [][]string{{"пока"}}, Instruction: "Only when leaving."}
	calls := mockProvider(t, s, "allow")
	preview, err := s.PreviewKeyword(t.Context(), "всем пока", rule)
	require.NoError(t, err)
	require.Equal(t, "allow", preview.Prepared.InputDecision)
	require.NotEmpty(t, preview.Audio)
	require.Equal(t, 3, *calls)
	require.Empty(t, *frames)
	require.Empty(t, s.jobs)
	rule.Enabled = true
	require.NoError(t, cfg.Mutate(func(c *config.Config) error { c.AIMessages.KeywordRules = []config.KeywordRule{rule}; return nil }))
	s.Sync(t.Context())
	*frames = nil
	j, err := s.AdmitKeyword(t.Context(), "twitch", "a", "viewer", "Viewer", "всем пока", "bye", "")
	require.NoError(t, err)
	calls = mockProvider(t, s, "review")
	s.process(t.Context(), j.ID)
	require.Equal(t, 2, *calls)
	require.Equal(t, "review_pending", s.jobs[j.ID].State)
	require.Empty(t, *frames)
}

func TestConfiguredKeywordLimitsApplyToRecentAttempts(t *testing.T) {
	now := time.Now()
	s := Service{keywordAttempts: map[string][]time.Time{"bye": {now.Add(-40 * time.Minute), now.Add(-12 * time.Second)}}}
	c := config.DefaultAIMessages()
	c.KeywordRules = []config.KeywordRule{{ID: "bye", Enabled: true, Groups: [][]string{{"пока"}}}, {ID: "other", Enabled: true, Groups: [][]string{{"привет"}}}}
	c.Limits.KeywordIntervalSeconds = 13
	_, err := s.keywordAdmission(c, "bye", "пока", now)
	require.ErrorContains(t, err, "keyword_limit")
	c.Limits.KeywordIntervalSeconds = 12
	_, err = s.keywordAdmission(c, "bye", "пока", now)
	require.NoError(t, err)
	c.Limits.KeywordAttemptsPerHour = 2
	_, err = s.keywordAdmission(c, "bye", "пока", now)
	require.ErrorContains(t, err, "keyword_limit")
	_, err = s.keywordAdmission(c, "other", "привет", now)
	require.NoError(t, err)
	_, err = s.keywordAdmission(c, "bye", "пока", now.Add(20*time.Minute))
	require.NoError(t, err)
}
