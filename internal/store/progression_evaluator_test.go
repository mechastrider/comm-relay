package store_test

import (
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/muonsoft/errors"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

func TestEvaluateProgression_WhenRepeatableThresholdCrossed_ExpectAllNewOccurrencesOnce(t *testing.T) {
	// Arrange
	s, _ := openTestStore(t)
	now := time.Date(2026, 9, 12, 13, 0, 0, 0, time.UTC)
	identity := store.ChatIdentity{Platform: "twitch", UserID: "repeat", DisplayName: "Repeat"}
	for range 10 {
		require.NoError(t, s.ApplyChat(identity, store.ActivitySettings{}, testDayResetHour, now))
	}
	viewerID, known := s.ViewerIDForIdentity("twitch", "repeat")
	require.True(t, known)
	_, err := s.CreateAchievement(store.CreateAchievementInput{ID: "repeat_messages", Name: "Repeat messages", Enabled: true, Metric: store.ProgressionMetricMessageCount, Target: 5, Repeatable: true, Now: now})
	require.NoError(t, err)

	// Act
	first, err := s.EvaluateProgression(store.ProgressionEvaluationInput{ViewerID: viewerID, CauseMetric: store.ProgressionMetricMessageCount, Now: now})
	require.NoError(t, err)
	second, err := s.EvaluateProgression(store.ProgressionEvaluationInput{ViewerID: viewerID, CauseMetric: store.ProgressionMetricMessageCount, Now: now.Add(time.Minute)})
	require.NoError(t, err)

	// Assert
	var repeated []store.AchievementUnlock
	for _, unlock := range first.Unlocks {
		if unlock.AchievementID == "repeat_messages" {
			repeated = append(repeated, unlock)
		}
	}
	require.Len(t, repeated, 2)
	assert.Equal(t, 1, repeated[0].Occurrence)
	assert.Equal(t, 2, repeated[1].Occurrence)
	assert.Empty(t, second.Unlocks)
}

func TestEvaluateProgression_WhenLevelChanges_ExpectDerivedTransitionWithoutXPBonus(t *testing.T) {
	// Arrange
	s, _ := openTestStore(t)
	now := time.Date(2026, 9, 12, 13, 0, 0, 0, time.UTC)
	_, err := s.CreateProgressionLevel(store.CreateProgressionLevelInput{ID: "fifty", Title: "Fifty", MinXP: 50, Announce: true, Now: now})
	require.NoError(t, err)
	identity := store.ChatIdentity{Platform: "twitch", UserID: "level", DisplayName: "Level"}
	award, err := s.GrantAward(store.GrantAwardInput{Identity: identity, AwardID: "spotter", AwardName: "Spotter", Points: 50, DayResetHour: testDayResetHour, Now: now})
	require.NoError(t, err)

	// Act
	result, err := s.EvaluateProgression(store.ProgressionEvaluationInput{ViewerID: award.ViewerID, CauseMetric: store.ProgressionMetricXP, PreviousXP: 0, HasPreviousXP: true, Now: now})

	// Assert
	require.NoError(t, err)
	require.NotNil(t, result.PreviousLevel)
	require.NotNil(t, result.CurrentLevel)
	assert.NotEqual(t, result.PreviousLevel.ID, result.CurrentLevel.ID)
	xp, err := s.ProgressionMetricValue(award.ViewerID, store.ProgressionMetricXP, "")
	require.NoError(t, err)
	assert.Equal(t, 50, xp)
}

func TestAppendInteractionEvent_WhenFactWriteFails_ExpectNoCommandUnlock(t *testing.T) {
	// Arrange
	s, _ := openTestStore(t)
	now := time.Date(2026, 9, 12, 13, 0, 0, 0, time.UTC)
	identity := store.ChatIdentity{Platform: "twitch", UserID: "rollback", DisplayName: "Rollback"}
	require.NoError(t, s.ApplyChat(identity, store.ActivitySettings{}, testDayResetHour, now))
	viewerID, known := s.ViewerIDForIdentity("twitch", "rollback")
	require.True(t, known)
	_, err := s.CreateAchievement(store.CreateAchievementInput{ID: "command_unlock", Name: "Command unlock", Enabled: true, Metric: store.ProgressionMetricCommandCount, SubjectID: "gg", SubjectLabel: "gg", Target: 1, Now: now})
	require.NoError(t, err)
	s.SetInteractionEventInsertHookForTest(func() error { return errors.New("injected failure") })

	// Act
	bundle, err := s.AppendInteractionEventResult(store.AppendInteractionEventInput{Kind: store.InteractionEventCommand, ViewerID: viewerID, CommandID: "gg", CommandTrigger: "gg", Now: now})
	s.SetInteractionEventInsertHookForTest(nil)

	// Assert
	require.Error(t, err)
	assert.Empty(t, bundle.Unlocks)
	unlockHistory, listErr := s.ListAchievementUnlocks(viewerID)
	require.NoError(t, listErr)
	for _, unlock := range unlockHistory {
		assert.NotEqual(t, "command_unlock", unlock.AchievementID)
	}
}

func TestAppendInteractionEventResult_WhenCommandUnlocks_ExpectOnePostCommitBundle(t *testing.T) {
	// Arrange
	s, _ := openTestStore(t)
	now := time.Date(2026, 9, 12, 13, 0, 0, 0, time.UTC)
	identity := store.ChatIdentity{Platform: "twitch", UserID: "bundle", DisplayName: "Bundle"}
	require.NoError(t, s.ApplyChat(identity, store.ActivitySettings{}, testDayResetHour, now))
	viewerID, known := s.ViewerIDForIdentity("twitch", "bundle")
	require.True(t, known)
	command, err := s.CreateCommand(store.CreateCommandInput{ID: "bundle_command", Trigger: "bundle", Enabled: true, SplashTemplate: "{viewer}", DurationMs: 3000})
	require.NoError(t, err)
	_, err = s.CreateAchievement(store.CreateAchievementInput{ID: "bundle_command", Name: "Bundle command", Enabled: true, Metric: store.ProgressionMetricCommandCount, SubjectID: command.ID, SubjectLabel: command.Trigger, Target: 1, Now: now})
	require.NoError(t, err)

	// Act
	bundle, err := s.AppendInteractionEventResult(store.AppendInteractionEventInput{Kind: store.InteractionEventCommand, ViewerID: viewerID, CommandID: command.ID, CommandTrigger: command.Trigger, Now: now})

	// Assert
	require.NoError(t, err)
	require.Len(t, bundle.Evaluations, 1)
	require.Len(t, bundle.Unlocks, 1)
	assert.Equal(t, "bundle_command", bundle.Unlocks[0].AchievementID)
	assert.NotEmpty(t, bundle.Unlocks[0].ID)
}

func TestCharacterReplyReplayAfterAuditDeletionAndViewerMerge(t *testing.T) {
	s, path := openTestStore(t)
	ctx := t.Context()
	now := time.Now()
	dispatch := func(jobID, viewerID string) *store.ReplyProgression {
		record := store.AIRecord{ID: jobID, ViewerID: viewerID, Revision: 1, State: "ready", CreatedAt: now, UpdatedAt: now, Payload: []byte("{}")}
		require.NoError(t, s.CreateAIRecord(ctx, record, "ephemeral:"+jobID))
		record.State = "dispatched"
		record.Revision++
		result, err := s.DispatchAIResponse(ctx, record, 1, "twitch", "same-message", "Alice", config.ReactionFilter{ResponseType: "character_reply", CharacterID: "jake"})
		require.NoError(t, err)
		require.NotNil(t, result)
		return result
	}
	original := dispatch("job", "twitch:alice")
	require.NoError(t, s.DeleteAIRecord(ctx, "job"))
	require.NoError(t, s.ApplyChat(store.ChatIdentity{Platform: "youtube", UserID: "alice", DisplayName: "Alice"}, store.ActivitySettings{}, testDayResetHour, now))
	target, ok := s.ViewerIDForIdentity("youtube", "alice")
	require.True(t, ok)
	require.NoError(t, s.Merge(original.ViewerID, target, testDayResetHour, now))
	require.NoError(t, s.Close())
	s, err := store.Open(path, store.OpenOptions{})
	require.NoError(t, err)
	t.Cleanup(func() { require.NoError(t, s.Close()) })
	replay := dispatch("replay", original.ViewerID)
	responses, err := s.ProgressionMetricValue(target, store.ProgressionMetricAIResponseCount, "")
	require.NoError(t, err)
	require.Equal(t, 1, responses)
	require.Equal(t, target, replay.ViewerID)
	require.Empty(t, replay.Bundle.Unlocks)
	for _, subject := range []string{"", "jake"} {
		count, err := s.ProgressionMetricValue(target, store.ProgressionMetricCharacterReplyCount, subject)
		require.NoError(t, err)
		require.Equal(t, 1, count)
	}
}

func TestFixedCharacterListProgress(t *testing.T) {
	s, _ := openTestStore(t)
	now := time.Now()
	dispatch := func(viewer, character string) *store.ReplyProgression {
		t.Helper()
		id := uuid.NewString()
		record := store.AIRecord{ID: id, ViewerID: "twitch:" + viewer, Revision: 1, State: "ready", CreatedAt: now, UpdatedAt: now, Payload: []byte("{}")}
		require.NoError(t, s.CreateAIRecord(t.Context(), record, "ephemeral:"+id))
		record.State = "dispatched"
		record.Revision++
		result, err := s.DispatchAIResponse(t.Context(), record, 1, "twitch", id, viewer, config.ReactionFilter{ResponseType: "character_reply", CharacterID: character})
		require.NoError(t, err)
		require.NotNil(t, result)
		return result
	}
	cast := []string{"fahad", "ryana", "jake", "malthus", "bounty_hunter", "rom"}
	var alice, bob string
	for _, id := range cast {
		alice = dispatch("alice", "fahad").ViewerID
		bob = dispatch("bob", id).ViewerID
	}
	dispatch("alice", "unlisted")
	rule := store.CreateAchievementInput{ID: "frequencies", Name: "На всех частотах", Enabled: true, Announce: true, Metric: store.ProgressionMetricCharacterReplyCount, SubjectIDs: cast}
	created, err := s.CreateAchievement(rule)
	require.NoError(t, err)
	require.Equal(t, 6, created.Revision.Target)
	require.NoError(t, s.ReconcileProgression(t.Context(), 1))
	progress := func(viewer string) store.ViewerAchievementProgress {
		t.Helper()
		p, readErr := s.GetViewerProgression(viewer)
		require.NoError(t, readErr)
		for _, a := range p.Achievements {
			if a.Definition.ID == rule.ID {
				return a
			}
		}
		t.Fatal("missing achievement")
		return store.ViewerAchievementProgress{}
	}
	require.Equal(t, 1, progress(alice).Value)
	require.Equal(t, 0, progress(alice).Occurrences)
	require.Equal(t, 6, progress(bob).Value)
	history, err := s.GetViewerProgression(bob)
	require.NoError(t, err)
	require.Condition(t, func() bool {
		for _, unlock := range history.Unlocks {
			if unlock.AchievementID == rule.ID {
				return unlock.Backfilled && unlock.SessionID == ""
			}
		}
		return false
	})
	for _, id := range cast[1:5] {
		require.Empty(t, dispatch("alice", id).Bundle.Unlocks)
	}
	live := dispatch("alice", "rom").Bundle.Unlocks
	require.Len(t, live, 1)
	require.False(t, live[0].Backfilled)
	require.Equal(t, rule.ID, live[0].AchievementID)
	require.Empty(t, dispatch("alice", "rom").Bundle.Unlocks)
	require.Equal(t, 1, progress(alice).Occurrences)
	slices.Reverse(cast)
	updated, err := s.UpdateAchievement(rule)
	require.NoError(t, err)
	require.Equal(t, created.ActiveRevision, updated.ActiveRevision)
	cast[0] = "new-character"
	updated, err = s.UpdateAchievement(rule)
	require.NoError(t, err)
	require.Equal(t, created.ActiveRevision+1, updated.ActiveRevision)
	for _, invalid := range [][]string{{}, {"jake", "jake"}, {""}} {
		rule.SubjectIDs = invalid
		_, err := s.UpdateAchievement(rule)
		require.ErrorIs(t, err, store.ErrProgressionValidation)
	}
}

func TestAIResponseFiltersApplyTogetherToOneViewer(t *testing.T) {
	s, _ := openTestStore(t)
	rules := map[string]config.ReactionFilter{
		"automatic": {ResponseType: "keyword_reaction"},
		"bill":      {CharacterID: "fahad", ImageID: "fahadbill"},
		"chess":     {CharacterID: "malthus", ImageID: "batchall"},
		"evac":      {CharacterID: "ryana", ImageID: "evac"},
		"secret":    {ResponseType: "keyword_reaction", CharacterID: "rom", RuleID: "rom-off-record"},
	}
	for name, filter := range rules {
		_, err := s.CreateAchievement(store.CreateAchievementInput{ID: name, Name: name, Enabled: true, Secret: name == "secret", Metric: store.ProgressionMetricAIResponseCount, Target: 1, ReactionFilter: filter})
		require.NoError(t, err)
	}
	for _, tc := range []struct {
		kind, character, image, rule string
		unlocks                      []string
	}{
		{"keyword_reaction", "fahad", "fahadbill", "repairs", []string{"automatic", "bill"}},
		{"character_reply", "fahad", "fahadbill", "", []string{"bill"}},
		{"character_reply", "fahad", "portrait", "", nil},
		{"character_reply", "malthus", "batchall", "", []string{"chess"}},
		{"keyword_reaction", "ryana", "evac", "landing", []string{"automatic", "evac"}},
		{"character_reply", "ryana", "batchall", "", nil},
		{"keyword_reaction", "rom", "watch", "rom-call", []string{"automatic"}},
		{"keyword_reaction", "rom", "watch", "rom-off-record", []string{"automatic", "secret"}},
		{"character_reply", "rom", "watch", "", nil},
	} {
		t.Run(tc.kind+"-"+tc.character+"-"+tc.image+"-"+tc.rule, func(t *testing.T) {
			now := time.Now()
			id := uuid.NewString()
			r := store.AIRecord{ID: id, ViewerID: "twitch:" + id, Revision: 1, State: "ready", CreatedAt: now, UpdatedAt: now, Payload: []byte("{}")}
			require.NoError(t, s.CreateAIRecord(t.Context(), r, id))
			r.Revision++
			r.State = "dispatched"
			got, err := s.DispatchAIResponse(t.Context(), r, 1, "twitch", id, "Viewer", config.ReactionFilter{ResponseType: tc.kind, CharacterID: tc.character, ImageID: tc.image, RuleID: tc.rule})
			require.NoError(t, err)
			var unlocked []string
			for _, u := range got.Bundle.Unlocks {
				unlocked = append(unlocked, u.AchievementID)
			}
			require.ElementsMatch(t, tc.unlocks, unlocked)
			addressed, err := s.ProgressionMetricValue(got.ViewerID, store.ProgressionMetricCharacterReplyCount, "")
			require.NoError(t, err)
			require.Equal(t, tc.kind == "character_reply", addressed == 1)
		})
	}
}

func TestResponseThresholdReachedBeforeRuleCreationBackfillsSilently(t *testing.T) {
	s, _ := openTestStore(t)
	now := time.Now()
	filter := config.ReactionFilter{ResponseType: "keyword_reaction", CharacterID: "pilot", ImageID: "portrait", RuleID: "landing"}
	dispatch := func(id string) *store.ReplyProgression {
		t.Helper()
		r := store.AIRecord{ID: id, ViewerID: "twitch:pilot", Revision: 1, State: "ready", CreatedAt: now, UpdatedAt: now, Payload: []byte("{}")}
		require.NoError(t, s.CreateAIRecord(t.Context(), r, id))
		r.State = "dispatched"
		r.Revision++
		result, err := s.DispatchAIResponse(t.Context(), r, 1, "twitch", id, "Pilot", filter)
		require.NoError(t, err)
		return result
	}
	dispatch("past")
	_, err := s.CreateAchievement(store.CreateAchievementInput{ID: "first", Name: "First", Enabled: true, Metric: store.ProgressionMetricAIResponseCount, ReactionFilter: filter, Target: 1})
	require.NoError(t, err)
	live := dispatch("next")
	require.Empty(t, live.Bundle.Unlocks)
	require.NoError(t, s.ReconcileProgression(t.Context(), 10))
	history, err := s.GetViewerProgression(live.ViewerID)
	require.NoError(t, err)
	found := false
	for _, u := range history.Unlocks {
		if u.AchievementID == "first" {
			found = true
			require.True(t, u.Backfilled)
		}
	}
	require.True(t, found)
}
