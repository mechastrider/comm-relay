package store_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/store"
)

func TestCollectionGraphValidation(t *testing.T) {
	s, _ := openTestStore(t)
	rule := store.CreateAchievementInput{ID: "group", Name: "Group", Metric: store.ProgressionMetricAchievementAll}
	for _, ids := range [][]string{nil, {}, {" "}, {"gg_missing"}, {"group"}, {"cheerleader", "cheerleader"}} {
		rule.SubjectIDs = ids
		_, err := s.CreateAchievement(rule)
		require.ErrorIs(t, err, store.ErrProgressionValidation)
	}
	rule.SubjectIDs = []string{"cheerleader", "copilot"}
	rule.Target = 1
	_, err := s.CreateAchievement(rule)
	require.ErrorIs(t, err, store.ErrProgressionValidation)
	rule.Target = 0
	rule.Repeatable = true
	_, err = s.CreateAchievement(rule)
	require.ErrorIs(t, err, store.ErrProgressionValidation)
	rule.Repeatable = false
	_, err = s.CreateAchievement(rule)
	require.NoError(t, err)
	rule.SubjectIDs = []string{"copilot", "cheerleader"}
	a, err := s.UpdateAchievement(rule)
	require.NoError(t, err)
	require.Equal(t, 1, a.ActiveRevision)
	require.ErrorIs(t, s.DeleteAchievement("copilot", time.Now()), store.ErrAchievementDependency)
	rule.ID = "copilot"
	rule.SubjectIDs = []string{"group"}
	_, err = s.UpdateAchievement(rule)
	require.ErrorIs(t, err, store.ErrAchievementDependency)
	require.NoError(t, s.DeleteAchievement("group", time.Now()))
	require.NoError(t, s.DeleteAchievement("copilot", time.Now()))
}

func TestCollectionMergeAndDisabledHistory(t *testing.T) {
	s, _ := openTestStore(t)
	now := time.Now()
	seed := func(id string) string {
		require.NoError(t, s.ApplyChat(store.ChatIdentity{Platform: "twitch", UserID: id, DisplayName: id}, store.ActivitySettings{}, 6, now))
		viewer, ok := s.ViewerIDForIdentity("twitch", id)
		require.True(t, ok)
		rule := store.CreateAchievementInput{ID: id, Name: id, Enabled: true, Metric: store.ProgressionMetricXP, Target: 1}
		_, err := s.CreateAchievement(rule)
		require.NoError(t, err)
		inserted, err := s.InsertAchievementUnlock(store.InsertAchievementUnlockInput{ViewerID: viewer, AchievementID: id, Name: id, Revision: 1, Occurrence: 1})
		require.NoError(t, err)
		require.True(t, inserted)
		rule.Target = 2
		rule.Enabled = false
		_, err = s.UpdateAchievement(rule)
		require.NoError(t, err)
		return viewer
	}
	alice, bob := seed("first_leaf"), seed("second_leaf")
	create := func(id string, ids ...string) {
		_, err := s.CreateAchievement(store.CreateAchievementInput{ID: id, Name: id, Enabled: true, Metric: store.ProgressionMetricAchievementAll, SubjectIDs: ids})
		require.NoError(t, err)
	}
	create("historical", "first_leaf")
	create("combined", "historical", "second_leaf")
	require.NoError(t, s.ReconcileProgression(t.Context(), 1))
	require.NoError(t, s.Merge(bob, alice, 6, now))
	require.NoError(t, s.ReconcileProgression(t.Context(), 1))
	history, err := s.ListAchievementUnlocks(alice)
	require.NoError(t, err)
	var earned []string
	for _, u := range history {
		switch u.AchievementID {
		case "historical", "combined":
			require.True(t, u.Backfilled)
			require.Empty(t, u.SessionID)
		case "first_leaf", "second_leaf":
			require.Equal(t, 1, u.Revision)
		default:
			continue
		}
		earned = append(earned, u.AchievementID)
	}
	require.ElementsMatch(t, []string{"historical", "combined", "first_leaf", "second_leaf"}, earned)
}

func TestCollectionPendingBackfillStaysSilentOnRepeat(t *testing.T) {
	s, _ := openTestStore(t)
	now := time.Now()
	identity := store.ChatIdentity{Platform: "twitch", UserID: "alice", DisplayName: "Alice"}
	require.NoError(t, s.ApplyChat(identity, store.ActivitySettings{}, 6, now))
	viewer, ok := s.ViewerIDForIdentity("twitch", "alice")
	require.True(t, ok)
	_, err := s.CreateAchievement(store.CreateAchievementInput{ID: "repeated", Name: "Repeated", Enabled: true, Metric: store.ProgressionMetricCommandCount, SubjectID: "gg", Target: 1, Repeatable: true})
	require.NoError(t, err)
	fire := func() {
		result, fireErr := s.AppendInteractionEventResult(store.AppendInteractionEventInput{ViewerID: viewer, Kind: store.InteractionEventCommand, CommandID: "gg", CommandTrigger: "gg", Now: now})
		require.NoError(t, fireErr)
		require.Len(t, result.Unlocks, 1)
		require.Equal(t, "repeated", result.Unlocks[0].AchievementID)
	}
	fire()
	rule := store.CreateAchievementInput{ID: "late", Name: "Late", Enabled: true, Metric: store.ProgressionMetricAchievementAll, SubjectIDs: []string{"repeated"}}
	_, err = s.CreateAchievement(rule)
	require.NoError(t, err)
	fire()
	require.NoError(t, s.ReconcileProgression(t.Context(), 1))
	rule.SubjectIDs = append(rule.SubjectIDs, "achievement_first_message")
	updated, err := s.UpdateAchievement(rule)
	require.NoError(t, err)
	require.Equal(t, 2, updated.ActiveRevision)
	require.NoError(t, s.ReconcileProgression(t.Context(), 1))
	history, err := s.ListAchievementUnlocks(viewer)
	require.NoError(t, err)
	var revisions []int
	for _, u := range history {
		if u.AchievementID == "late" {
			require.True(t, u.Backfilled)
			require.Empty(t, u.SessionID)
			revisions = append(revisions, u.Revision)
		}
	}
	require.ElementsMatch(t, []int{1, 2}, revisions)
}
