package aimessage

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

func TestKeywordMatching(t *testing.T) {
	rules := []config.KeywordRule{
		{ID: "age", Enabled: true, AllowTypo: true, Groups: [][]string{{"джейк", "джейку"}, {"возраст", "сколько лет"}}},
		{ID: "rom", Enabled: true, AllowTypo: true, Groups: [][]string{{"товарищ майор"}}},
		{ID: "bye", Enabled: true, AllowTypo: true, Groups: [][]string{{"пока", "я пошёл"}}},
	}
	for text, want := range map[string]string{"Сколько лет, Джйек?": "age", "Джейк, привет": "", "Товарищ, маойр!": "rom", "товариш маойр": "", "я пошел": "bye", "ПОКА!": "bye", "показывай": "", "пора": "", "!say пока": ""} {
		matches := MatchKeywords(text, rules, "")
		if want == "" {
			require.Empty(t, matches, text)
		} else {
			require.Len(t, matches, 1)
			require.Equal(t, want, matches[0].RuleID, text)
		}
	}
	rules = append(rules, config.KeywordRule{ID: "second", Enabled: true, AllowTypo: true, Groups: rules[1].Groups})
	matches := MatchKeywords("Товарищ маойр, пока", rules, "")
	require.Len(t, matches, 3)
	require.True(t, matches[0].Approximate)
	require.False(t, matches[1].Approximate)
	require.True(t, matches[2].Approximate)

}

func TestKeywordSilenceConsumesOneCallAndKeepsExplicitRequestAvailable(t *testing.T) {
	s, cfg, frames := fixture(t)
	rule := config.KeywordRule{ID: "bye", Name: "Farewell", CharacterID: "jake", Enabled: true, Groups: [][]string{{"пока"}}, Instruction: "Only when leaving."}
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.Limits.KeywordRequestsPerHour = 1
		c.AIMessages.KeywordRules = []config.KeywordRule{rule}
		c.AIMessages.Limits.QueueCapacity = 1
		return nil
	}))
	s.Sync(t.Context())
	*frames = nil
	j, err := s.AdmitKeyword(t.Context(), "twitch", "a", "viewer", "Viewer", "Пока слушаю", "")
	require.NoError(t, err)
	_, err = s.AdmitKeyword(t.Context(), "twitch", "b", "other", "Other", "пока", "")
	require.ErrorContains(t, err, "keyword_busy")
	direct, err := s.AdmitInteraction(t.Context(), "twitch", "c", "viewer", "Viewer", "Hello", "jake")
	require.NoError(t, err)
	require.Equal(t, direct.ID, s.queue[0])
	calls := 0
	s.provider.Client = &http.Client{Transport: transportFunc(func(*http.Request) (*http.Response, error) {
		calls++
		return response(completion(t, map[string]any{"input_decision": "skip", "rule_id": "", "segments": []Segment{}, "display_text": "", "reason_code": "", "reason": "", "character_id": "", "image_id": ""})), nil
	})}
	s.process(t.Context(), j.ID)
	require.Equal(t, "skipped", s.jobs[j.ID].State)
	require.Equal(t, 1, calls)
	require.Empty(t, *frames)
	_, err = s.AdmitKeyword(t.Context(), "twitch", "d", "other", "Other", "пока", "")
	require.ErrorContains(t, err, "keyword_budget")
}

func TestKeywordRehearsalAndReviewedLiveResponse(t *testing.T) {
	s, cfg, frames := fixture(t)
	rule := config.KeywordRule{ID: "bye", Name: "Farewell", CharacterID: "jake", ImageIDs: []string{"image"}, Groups: [][]string{{"пока"}}, Instruction: "Only when leaving."}
	var bundles []store.ReplyProgression
	s.replyProgression = func(_ context.Context, result store.ReplyProgression) { bundles = append(bundles, result) }
	for _, filter := range []config.ReactionFilter{{ResponseType: "keyword_reaction"}, {RuleID: "bye", CharacterID: "jake", ImageID: "image"}, {RuleID: "broad"}} {
		_, err := s.db.CreateAchievement(store.CreateAchievementInput{Name: "Reaction", Enabled: true, Metric: store.ProgressionMetricAIResponseCount, ReactionFilter: filter, Target: 1})
		require.NoError(t, err)
	}
	calls := 0
	decision := "allow"
	s.provider.Client = &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		calls++
		if strings.Contains(r.URL.Path, "text-to-speech") {
			return response(wave(2)), nil
		}
		var body struct{ Messages []struct{ Content string } }
		require.NoError(t, json.NewDecoder(r.Body).Decode(&body))
		require.Contains(t, body.Messages[1].Content, "keyword_candidates")
		p := prepared(decision)
		p.RuleID = "bye"
		return response(completion(t, p)), nil
	})}
	rule.Enabled = true
	broad := rule
	broad.ID = "broad"
	broad.Instruction = "Only respond to a direct address."
	rules := []config.KeywordRule{broad, rule}
	preview, err := s.PreviewKeywords(t.Context(), "всем пока", rules)
	require.NoError(t, err)
	require.Equal(t, "allow", preview.Prepared.InputDecision)
	require.NotEmpty(t, preview.Audio)
	require.Equal(t, 2, calls)
	require.Empty(t, *frames)
	require.Empty(t, s.jobs)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error { c.AIMessages.KeywordRules = rules; return nil }))
	s.Sync(t.Context())
	*frames = nil
	j, err := s.AdmitKeyword(t.Context(), "twitch", "a", "twitch:viewer", "Viewer", "всем пока", "")
	require.NoError(t, err)
	calls = 0
	decision = "review"
	s.process(t.Context(), j.ID)
	require.Equal(t, 1, calls)
	require.Equal(t, "bye", s.jobs[j.ID].Keyword.ID)
	require.Equal(t, "review_pending", s.jobs[j.ID].State)
	require.Empty(t, *frames)
	require.Empty(t, bundles)
	approved, err := s.Action(t.Context(), j.ID, s.jobs[j.ID].Revision, "approve")
	require.NoError(t, err)
	s.process(t.Context(), approved.ID)
	require.Equal(t, "dispatched", s.jobs[j.ID].State)
	require.Len(t, bundles, 1)
	require.Len(t, bundles[0].Bundle.Unlocks, 2)
	require.Len(t, *frames, 1)
	require.Equal(t, 2, calls)
	_, err = s.AdmitKeyword(t.Context(), "twitch", "after-dispatch", "other", "Viewer", "пока", "")
	require.ErrorContains(t, err, "keyword_air_pause")
}

func TestConfiguredKeywordLimitsApplyToRecentAttempts(t *testing.T) {
	now := time.Now()
	s := Service{keywordAttempts: []time.Time{now.Add(-40 * time.Minute), now.Add(-12 * time.Second)}, keywordLastDispatch: now.Add(-12 * time.Second)}
	c := config.DefaultAIMessages().Limits
	c.KeywordAirPauseSeconds = 13
	require.Equal(t, "keyword_air_pause", s.keywordBlocked(c, now))
	c.KeywordAirPauseSeconds = 12
	require.Empty(t, s.keywordBlocked(c, now))
	c.KeywordRequestsPerHour = 2
	require.Equal(t, "keyword_budget", s.keywordBlocked(c, now))
	require.Empty(t, s.keywordBlocked(c, now.Add(20*time.Minute)))
}

func TestKeywordSelectionMustBelongToChosenRule(t *testing.T) {
	config := config.DefaultAIMessages()
	request := Utterance{Kind: "keyword_reaction", Candidates: []KeywordCandidate{
		{RuleID: "age", CharacterID: "jake", ImageIDs: []string{"image"}},
		{RuleID: "repair", CharacterID: "fahad", ImageIDs: []string{"arm"}},
	}}
	for _, choice := range []struct{ id, character, image string }{{"invented", "jake", "image"}, {"repair", "jake", "image"}, {"repair", "fahad", "image"}} {
		p := prepared("allow")
		p.RuleID, p.CharacterID, p.ImageID = choice.id, choice.character, choice.image
		var failure *ProviderError
		require.ErrorAs(t, validateSelection(p, config, request), &failure)
		require.Equal(t, "rule_id", failure.Field)
	}
}

func TestWholeKeywordAlternatives(t *testing.T) {
	t.Parallel()
	rule := config.KeywordRule{ID: "winter", Enabled: true, ExactMatch: true, Groups: [][]string{{"Охотник Мороз", "Hunter Frost", "🧊 лёд"}}}
	for _, text := range []string{"Охотник мороз", "  ОХОТНИК   Мороз?! ", "Hunter\tFROST…"} {
		got := MatchKeywords(text, []config.KeywordRule{rule}, "hunter")
		require.Len(t, got, 1, text)
		require.False(t, got[0].Approximate)
		require.Equal(t, "hunter", got[0].CharacterID)
	}
	got := MatchKeywords("  🧊 Лёд!", []config.KeywordRule{rule}, "hunter")
	require.Len(t, got, 1)
	require.Equal(t, [][2]int{{2, 8}}, got[0].Ranges)
	require.Equal(t, []string{"🧊 Лёд"}, got[0].Words)
	for _, text := range []string{"Это не Охотник Мороз", "Охотник мороз подарок", "Охтник мороз", "!Охотник Мороз", "Охотник, Мороз", "Охотник-Мороз", "«Охотник Мороз»", "🧊 лед"} {
		require.Empty(t, MatchKeywords(text, []config.KeywordRule{rule}, "hunter"), text)
	}
	broad := config.KeywordRule{ID: "broad", Enabled: true, Groups: [][]string{{"Мороз"}}}
	require.Len(t, MatchKeywords("Охотник мороз", []config.KeywordRule{broad, rule}, ""), 2)
	rule.PriorityOverNames = true
	other := rule
	other.ID = "other"
	rules := []config.KeywordRule{broad, rule, other}
	got = MatchKeywords("Охотник мороз", rules, "")
	require.Len(t, got, 1)
	require.Equal(t, "winter", got[0].RuleID)
	rules[1].Enabled = false
	require.Equal(t, "other", MatchKeywords("Охотник мороз", rules, "")[0].RuleID)
}

func TestWholeKeywordValidation(t *testing.T) {
	t.Parallel()
	var c config.AIMessages
	r := config.KeywordRule{ID: "seasonal", Name: "Winter", Instruction: "Reply", Groups: [][]string{{"winter"}}, PriorityOverNames: true}
	valid := func() bool { return c.ValidKeywordRules([]config.KeywordRule{r}) }
	require.False(t, valid())
	r.ExactMatch = true
	require.True(t, valid())
	r.AllowTypo = true
	require.False(t, valid())
	r.AllowTypo = false
	r.Groups = append(r.Groups, []string{"more"})
	require.False(t, valid())
}
