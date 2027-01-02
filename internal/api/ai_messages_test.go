package api

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/mechastrider/comm-relay/internal/credentials"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
	"github.com/mechastrider/comm-relay/internal/store"
)

func TestAIConfig_OmittedFieldsPreserveDisabledSettings(t *testing.T) {
	handler := testHandler(t)
	get := httptest.NewRecorder()
	handler.ServeHTTP(get, httptest.NewRequest(http.MethodGet, "/api/config", nil))
	var payload map[string]any
	require.NoError(t, json.Unmarshal(get.Body.Bytes(), &payload))
	payload["ai_messages"].(map[string]any)["stream_context"] = "A fictional stream"
	for _, omit := range []bool{false, true} {
		if omit {
			delete(payload, "ai_messages")
			delete(payload, "features")
		}
		body, err := json.Marshal(payload)
		require.NoError(t, err)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/config/update", strings.NewReader(string(body))))
		require.Equal(t, http.StatusOK, rec.Code, rec.Body.String())
		var saved map[string]any
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &saved))
		require.NotContains(t, saved["features"].(map[string]any), "experimental_ai_messages")
		require.Equal(t, "A fictional stream", saved["ai_messages"].(map[string]any)["stream_context"])
	}
}
func TestAIRoutes_NoServiceIsUnavailable(t *testing.T) {
	mux := http.NewServeMux()
	registerAIRoutes(mux, nil)
	for _, action := range []string{"approve", "retry", "reject", "cancel", "resume", "clear-history", "test", "preview"} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/ai-messages/"+action, strings.NewReader(`{}`)))
		require.Equal(t, http.StatusServiceUnavailable, rec.Code)
	}
}

func TestAIPreview_StrictRequestBeforeProviderWork(t *testing.T) {
	h := aiMessagesHandler{service: &aimessage.Service{}}
	for _, body := range []string{`{"unknown":true}`, `{} {}`, `{`, strings.Repeat(" ", 8193)} {
		rec := httptest.NewRecorder()
		h.preview(rec, httptest.NewRequest(http.MethodPost, "/api/ai-messages/preview", strings.NewReader(body)))
		require.Equal(t, http.StatusBadRequest, rec.Code)
		require.Equal(t, "no-store", rec.Header().Get("Cache-Control"))
	}
}

func testAIIngest(t *testing.T) (*ViewerIngest, *aimessage.Service, *config.Store, *store.Store) {
	t.Helper()
	db := testViewerStore(t)
	cfg := testConfigStore(t)
	vault, err := credentials.Headless("", []string{"llm-api-key=OPENAI_API_KEY", "tts-api-key=ELEVENLABS_API_KEY"})
	require.NoError(t, err)
	cfg.Credentials = vault
	require.NoError(t, db.BindProviderKey(credentials.LLM, cfg.Snapshot().AIMessages.LLM.BaseURL))
	require.NoError(t, db.BindProviderKey(credentials.TTS, cfg.Snapshot().AIMessages.TTS.BaseURL))
	t.Setenv("OPENAI_API_KEY", "test-key")
	t.Setenv("ELEVENLABS_API_KEY", "test-key")
	dir := overlayassets.DirForConfig(cfg.Path())
	require.NoError(t, os.MkdirAll(dir, 0700))
	require.NoError(t, os.WriteFile(filepath.Join(dir, "asset_test.png"), []byte("fixture"), 0600))
	cmd, err := db.CreateCommand(store.CreateCommandInput{Trigger: "fixture", Enabled: true, Action: "alert", SplashTemplate: "fixture", ImageAsset: "asset_test.png", DurationMs: 5000})
	require.NoError(t, err)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.Features.ExperimentalAIMessages = true
		c.AIMessages.LLM.Model = "test"
		c.AIMessages.Characters = []config.AICharacter{{ID: "mason", Label: "Mason", VoiceID: "voice", DefaultDelivery: "neutral", Images: []config.AIImage{{ID: "repair", CommandID: cmd.ID}}}}
		return nil
	}))
	ai, err := aimessage.New(cfg, db, nil)
	require.NoError(t, err)
	ingest := NewViewerIngest(db, cfg, nil, nil, nil, nil, nil)
	ingest.SetAIMessages(ai)
	return ingest, ai, cfg, db
}

func TestAIIngest_QueuesWithoutOrdinaryViewerEffects(t *testing.T) {
	ingest, ai, cfg, db := testAIIngest(t)
	ingest.handleMessage(context.Background(), bus.ChatMessage{ID: "empty", Platform: "twitch", UserID: "viewer", Username: "Viewer", Message: "!m"})
	require.Empty(t, ai.List(context.Background(), "", "", 10).Items)
	ingest.handleMessage(context.Background(), bus.ChatMessage{ID: "one", Platform: "twitch", UserID: "viewer", Username: "Viewer", Message: "!say Hello"})
	jobs := ai.List(context.Background(), "", "", 10).Items
	require.Len(t, jobs, 1)
	require.Equal(t, "Hello", jobs[0].OriginalText)
	require.Equal(t, "queued", jobs[0].State)
	_, found := db.ViewerIDForIdentity("twitch", "viewer")
	require.False(t, found, "AI admission must not create ordinary viewer activity")
	require.True(t, aiTriggerConflict(cfg, "M", nil))
	require.True(t, aiTriggerConflict(cfg, "other", []string{"m"}))
}

func TestHostRoutesAtChatIngest(t *testing.T) {
	ingest, ai, cfg, db := testAIIngest(t)
	ctx := t.Context()
	send := func(id, text string) {
		ingest.handleMessage(ctx, bus.ChatMessage{ID: id, Platform: "twitch", UserID: "pilot", Username: "Pilot", Message: text})
	}
	send("legacy", "!gg")
	require.Empty(t, ai.List(ctx, "", "", 10).Items)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		ch := c.AIMessages.Characters[0]
		ch.ID, ch.Label, ch.ChatName = "riana", "Riana", "riana"
		c.AIMessages.Characters = append(c.AIMessages.Characters, ch)
		c.AIMessages.Limits.GlobalIntervalSeconds = 0
		c.AIMessages.Limits.ViewerCooldownSeconds = 0
		c.AIMessages.HostID = "mason"
		c.AIMessages.Reactions = map[string]config.AIReaction{"gg": {Enabled: true, Instruction: "Celebrate."}}
		return nil
	}))
	send("extra", "!gg please")
	send("other", "!bye")
	require.Empty(t, ai.List(ctx, "", "", 10).Items)
	send("first", "  !GG  ")
	first := ai.List(ctx, "", "", 10).Items
	require.Len(t, first, 1)
	require.Equal(t, "gg", first[0].Reaction)
	require.Equal(t, "mason", first[0].TargetID)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.HostID = "riana"
		c.AIMessages.Reactions["returning_viewer"] = config.AIReaction{Enabled: true, Instruction: "Welcome back."}
		c.AIMessages.Reactions["hi"] = config.AIReaction{Enabled: true, Instruction: "Say hi."}
		return nil
	}))
	send("second", "!gg")
	second := ai.List(ctx, "queued", "", 10).Items
	require.Len(t, second, 1)
	require.Equal(t, "riana", second[0].TargetID)
	require.NoError(t, db.StartSession(time.Now().Add(time.Minute)))
	send("auto", "hello")
	send("manual", "!hi")
	require.Equal(t, "already_greeted", ai.MessageState("twitch", "manual"))
	require.Equal(t, "queued", ai.MessageState("twitch", "auto"))
	require.Equal(t, "returning_viewer", ai.MessageStatus("twitch", "auto").Reaction)
}

func TestLivePromotionVoiceFollowsBannerAndOptIn(t *testing.T) {
	_, ai, cfg, db := testAIIngest(t)
	ctx := t.Context()
	require.NoError(t, cfg.Mutate(func(c *config.Config) error { c.AIMessages.HostID = "mason"; return nil }))
	result, err := db.ApplyAward(store.ChatIdentity{Platform: "twitch", UserID: "guest", Username: "Guest"}, 100, 0, time.Now())
	require.NoError(t, err)
	require.NotEmpty(t, result.Progression.LevelEventID)
	settings, err := db.GetProgressionAlertSettings()
	require.NoError(t, err)
	require.False(t, settings.HostVoice)
	settings.LevelEnabled = true
	_, err = db.UpdateProgressionAlertSettings(*settings, time.Now())
	require.NoError(t, err)
	client := &wsClient{send: make(chan []byte, 4)}
	hub := &Hub{clients: map[*wsClient]struct{}{client: {}}}
	publish := func() {
		require.NoError(t, publishLiveProgression(ctx, hub, ai, db, result.ViewerID, 0, false, result.Progression, 0))
	}
	publish()
	require.NotContains(t, string(<-client.send), "event_id")
	require.Empty(t, ai.List(ctx, "", "", 10).Items)
	settings.HostVoice = true
	_, err = db.UpdateProgressionAlertSettings(*settings, time.Now())
	require.NoError(t, err)
	publish()
	require.Contains(t, string(<-client.send), result.Progression.LevelEventID)
	jobs := ai.List(ctx, "", "", 10).Items
	require.Len(t, jobs, 1)
	require.Equal(t, result.Progression.LevelEventID, jobs[0].MessageID)
	require.Equal(t, "level_up", jobs[0].Reaction)
	require.LessOrEqual(t, jobs[0].ExpiresAt.Sub(jobs[0].CreatedAt), time.Duration(settings.DurationMs)*time.Millisecond)
	require.NoError(t, db.UpdateProgressionAlertsDisabled(result.ViewerID, true))
	publish()
	require.Empty(t, client.send)
}

func TestOrdinaryChatRoutesOnlyEligibleKeywordMatches(t *testing.T) {
	ingest, ai, cfg, db := testAIIngest(t)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.KeywordRules = []config.KeywordRule{{ID: "major", Name: "Major", CharacterID: "mason", Enabled: true, AllowTypo: true, Groups: [][]string{{"товарищ майор"}}, Instruction: "Answer direct calls."}}
		return nil
	}))
	msg := bus.ChatMessage{Platform: "twitch", UserID: "guest", Username: "Guest", Message: "Товарищ маойр!", ID: "bot", Badges: []string{"bot/1"}}
	ingest.handleMessage(t.Context(), msg)
	msg.Badges = nil
	msg.ID = "command"
	msg.Message = "!unknown товарищ майор"
	ingest.handleMessage(t.Context(), msg)
	require.Empty(t, ai.List(t.Context(), "", "", 10).Items)
	msg.ID = "ordinary"
	msg.Message = "Товарищ маойр!"
	ingest.handleMessage(t.Context(), msg)
	jobs := ai.List(t.Context(), "queued", "", 10).Items
	require.Len(t, jobs, 1)
	require.Equal(t, "major", jobs[0].Candidates[0].RuleID)
	require.Equal(t, msg.Message, jobs[0].OriginalText)
	_, ok := db.ViewerIDForIdentity(msg.Platform, msg.UserID)
	require.True(t, ok)
}

func TestAwardGrant_WhenSimulationPromotesViewer_ExpectBothBannerDurationsForHost(t *testing.T) {
	_, ai, cfg, db := testAIIngest(t)
	ctx := t.Context()
	require.NoError(t, cfg.Mutate(func(c *config.Config) error { c.AIMessages.HostID = "mason"; return nil }))
	settings, err := db.GetProgressionAlertSettings()
	require.NoError(t, err)
	settings.LevelEnabled, settings.HostVoice, settings.DurationMs = true, true, 5000
	_, err = db.UpdateProgressionAlertSettings(*settings, time.Now())
	require.NoError(t, err)
	client := &wsClient{send: make(chan []byte, 8)}
	hub := &Hub{clients: map[*wsClient]struct{}{client: {}}}
	handler := newAwardsHandler(db, hub, nil, cfg, nil)
	handler.ai = ai

	before := time.Now()
	rec := postAwardGrant(t, http.HandlerFunc(handler.handleGrant), `{"platform":"simulator","user_id":"alice","award_id":"mvp"}`)
	require.Equal(t, http.StatusOK, rec.Code, rec.Body.String())
	require.GreaterOrEqual(t, len(client.send), 2)
	var award wireAlert
	var promotion wireViewerProgression
	require.NoError(t, json.Unmarshal(<-client.send, &award))
	require.NoError(t, json.Unmarshal(<-client.send, &promotion))
	require.Equal(t, "award", award.Source)
	require.Positive(t, award.DurationMs)
	require.NotEmpty(t, promotion.EventID)
	require.Equal(t, settings.DurationMs, promotion.DurationMs)
	jobs := ai.List(ctx, "", "", 10).Items
	require.Len(t, jobs, 1)
	require.Equal(t, promotion.EventID, jobs[0].MessageID)
	window := time.Duration(award.DurationMs+promotion.DurationMs) * time.Millisecond
	require.False(t, jobs[0].ExpiresAt.Before(before.Add(window)))
	require.False(t, jobs[0].ExpiresAt.After(time.Now().Add(window)))
}

func TestAIIngest_NaturalAddressCountsOnceWithoutGreeting(t *testing.T) {
	ingest, ai, cfg, db := testAIIngest(t)
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		c.AIMessages.Characters[0].ChatAddress = &config.ChatAddress{Enabled: true, Names: []string{"Мейсон", "Пилот"}}
		c.AIMessages.Commands = []config.AICommand{{CharacterID: "mason", Trigger: "mason", Enabled: true}}
		c.AIMessages.HostID = "mason"
		c.AIMessages.Reactions = map[string]config.AIReaction{"new_viewer": {Enabled: true, Instruction: "Welcome."}}
		c.ActivityXP = 3
		c.ActivityIntervalSeconds = 60
		c.ActivitySessionLimit = 5
		return nil
	}))
	ctx := t.Context()
	now := time.Now()
	msg := bus.ChatMessage{ID: "first", Platform: "twitch", UserID: "one", Username: "Viewer", Message: "Пилот,как дела?", Timestamp: now}
	ingest.handleMessage(ctx, msg)
	jobs := ai.List(ctx, "", "", 10).Items
	require.Len(t, jobs, 1)
	require.Equal(t, "mason", jobs[0].TargetID)
	require.Equal(t, "как дела?", jobs[0].OriginalText)
	require.Empty(t, jobs[0].Reaction)
	viewerID, ok := db.ViewerIDForIdentity("twitch", "one")
	require.True(t, ok)
	msg.ID, msg.Message = "second", "Мейсон, привет"
	ingest.handleMessage(ctx, msg)
	msg.ID, msg.Message = "legacy", "!mason привет"
	ingest.handleMessage(ctx, msg)
	viewer, err := db.Get(viewerID, 0, now)
	require.NoError(t, err)
	require.Equal(t, 2, viewer.MessageCount)
	require.Equal(t, 3, viewer.XP)
	require.Len(t, ai.List(ctx, "", "", 10).Items, 1)
}

func TestAIIngest_PriorityWholeMessage(t *testing.T) {
	ingest, ai, cfg, db := testAIIngest(t)
	rule := config.KeywordRule{ID: "winter-contract", Name: "Winter", CharacterID: "mason", ImageIDs: []string{"repair"}, Instruction: "Announce", Enabled: true, ExactMatch: true, PriorityOverNames: true, Groups: [][]string{{"Охотник Мороз"}}}
	require.NoError(t, cfg.Mutate(func(c *config.Config) error {
		a := &c.AIMessages
		a.Characters[0].ChatAddress = &config.ChatAddress{Enabled: true, Names: []string{"Охотник"}}
		a.HostID = "mason"
		a.Reactions = map[string]config.AIReaction{"new_viewer": {Enabled: true, Instruction: "Welcome."}}
		a.KeywordRules = []config.KeywordRule{rule}
		c.ActivityXP = 3
		c.ActivitySessionLimit = 5
		c.ActivityIntervalSeconds = 60
		return nil
	}))
	ctx := t.Context()
	msg := bus.ChatMessage{ID: "winter", Platform: "youtube", UserID: "one", Username: "Viewer", Message: "Охотник мороз!", Timestamp: time.Now()}
	c := cfg.Snapshot()
	_, _, matched := parseChatAIInteraction(msg, c, db)
	require.False(t, matched)
	require.False(t, ai.KeywordShadowed(msg.Message, c.AIMessages.KeywordRules))
	candidates, err := ai.CheckKeywords(msg.Message, c.AIMessages.KeywordRules)
	require.NoError(t, err)
	ingest.handleMessage(ctx, msg)
	jobs := ai.List(ctx, "", "", 10).Items
	require.Len(t, jobs, 1)
	require.Equal(t, "keyword_reaction", jobs[0].Kind)
	require.Equal(t, msg.Message, jobs[0].OriginalText)
	require.Equal(t, candidates, jobs[0].Candidates)
	require.Len(t, candidates, 1)
	require.Equal(t, rule.ID, candidates[0].RuleID)
	require.Equal(t, rule.ImageIDs, candidates[0].ImageIDs)
	id, ok := db.ViewerIDForIdentity(msg.Platform, msg.UserID)
	require.True(t, ok)
	viewer, err := db.Get(id, 0, msg.Timestamp)
	require.NoError(t, err)
	require.Equal(t, 1, viewer.MessageCount)
	require.Equal(t, 3, viewer.XP)
	msg.ID, msg.UserID = "busy", "two"
	ingest.handleMessage(ctx, msg)
	require.Len(t, ai.List(ctx, "", "", 10).Items, 1)
	c.AIMessages.KeywordRules[0].PriorityOverNames = false
	require.True(t, ai.KeywordShadowed(msg.Message, c.AIMessages.KeywordRules))
	payload, target, matched := parseChatAIInteraction(msg, c, db)
	require.True(t, matched)
	require.Equal(t, "мороз!", payload)
	require.Equal(t, "mason", target)
	c.AIMessages.KeywordRules[0].PriorityOverNames = true
	msg.Message = "Охотник, как дела?"
	payload, _, matched = parseChatAIInteraction(msg, c, db)
	require.True(t, matched)
	require.Equal(t, "как дела?", payload)
}
