package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/command"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/leaderboard"
	"github.com/mechastrider/comm-relay/internal/store"
)

func installLeaderboardCommand(t *testing.T, db *store.Store) {
	t.Helper()
	_, err := db.CreateCommand(store.CreateCommandInput{Trigger: "scores", Action: store.CommandActionShowLeaderboard, Enabled: true, CooldownSeconds: 30})
	require.NoError(t, err)
}

func TestLegacyAlertDoesNotMatchChat(t *testing.T) {
	env := newTestEnv(t, bus.New(0))
	cmd, err := env.ViewerStore.GetCommand("gg")
	require.NoError(t, err)
	require.True(t, cmd.Enabled)
	m := command.NewMatcher(env.ViewerStore)
	_, ok := m.Lookup("!gg")
	require.False(t, ok)
}

func TestViewerIngest_WhenCommand_ExpectMessageCountWithoutXP(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)
	installLeaderboardCommand(t, env.ViewerStore)

	cfg := env.ConfigStore.Snapshot()
	cfg.ActivityXP = 5
	require.NoError(t, env.ConfigStore.Replace(cfg))

	seedViewer(t, env, "twitch", "42", "Alice")

	beforeRec := httptest.NewRecorder()
	env.Handler.ServeHTTP(beforeRec, httptest.NewRequest(http.MethodGet, "/api/viewers", nil))
	require.Equal(t, http.StatusOK, beforeRec.Code)

	var before struct {
		Viewers []struct {
			MessageCount int `json:"message_count"`
			XP           int `json:"xp"`
		} `json:"viewers"`
	}
	require.NoError(t, json.Unmarshal(beforeRec.Body.Bytes(), &before))
	require.Len(t, before.Viewers, 1)
	require.Equal(t, 1, before.Viewers[0].MessageCount)
	require.Equal(t, 5, before.Viewers[0].XP)

	require.NoError(t, b.Publish(bus.ChatMessageReceived(bus.ChatMessage{
		ID:       "cmd-gg",
		Platform: "twitch",
		UserID:   "42",
		Username: "alice",
		Message:  "!scores",
	})))

	require.Eventually(t, func() bool {
		rec := httptest.NewRecorder()
		env.Handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/viewers", nil))
		if rec.Code != http.StatusOK {
			return false
		}
		var payload struct {
			Viewers []struct {
				MessageCount int `json:"message_count"`
				XP           int `json:"xp"`
			} `json:"viewers"`
		}
		if json.Unmarshal(rec.Body.Bytes(), &payload) != nil {
			return false
		}
		return len(payload.Viewers) == 1 &&
			payload.Viewers[0].MessageCount == 2 &&
			payload.Viewers[0].XP == 5
	}, 2*time.Second, 25*time.Millisecond)
}

func TestCommandFire_WhenShowLeaderboardAction_ExpectTimedStateNoAlertAndOneEvent(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)
	cfg := env.ConfigStore.Snapshot()
	cfg.ActivityXP = 0
	require.NoError(t, env.ConfigStore.Replace(cfg))
	_, err := env.ViewerStore.CreateCommand(store.CreateCommandInput{
		Action:          store.CommandActionShowLeaderboard,
		Trigger:         "leaderboard",
		Enabled:         true,
		CooldownSeconds: 180,
	})
	require.NoError(t, err)

	client := &wsClient{hub: env.Hub, send: make(chan []byte, ClientSendBuffer)}
	env.Hub.register(client)
	<-client.send // initial visibility snapshot
	<-client.send // initial viewer contract state snapshot
	t.Cleanup(func() { env.Hub.unregister(client) })

	publish := func(id string) {
		require.NoError(t, b.Publish(bus.ChatMessageReceived(bus.ChatMessage{
			ID:          id,
			Platform:    "twitch",
			UserID:      "42",
			DisplayName: "Alice",
			Message:     "  !LEADERBOARD  ",
		})))
	}
	publish("leaderboard-command-1")
	require.Eventually(t, func() bool {
		return env.Visibility.Current().State == leaderboard.StateTimed &&
			env.Visibility.Current().Reason == leaderboard.ReasonCommand
	}, time.Second, time.Millisecond)
	firstDeadline := env.Visibility.Current().VisibleUntil
	require.NotNil(t, firstDeadline)

	publish("leaderboard-command-2")
	require.Eventually(t, func() bool {
		viewerID, ok := env.ViewerStore.ViewerIDForIdentity("twitch", "42")
		if !ok {
			return false
		}
		viewer, getErr := env.ViewerStore.Get(viewerID, cfg.DayResetHour, time.Now())
		return getErr == nil && viewer.MessageCount == 2
	}, time.Second, time.Millisecond)
	require.Equal(t, *firstDeadline, *env.Visibility.Current().VisibleUntil)

	for len(client.send) > 0 {
		var frame map[string]any
		require.NoError(t, json.Unmarshal(<-client.send, &frame))
		require.NotEqual(t, "alert", frame["type"])
	}
	viewerID, ok := env.ViewerStore.ViewerIDForIdentity("twitch", "42")
	require.True(t, ok)
	events, err := env.ViewerStore.ListInteractionEventsByViewer(viewerID)
	require.NoError(t, err)
	var commandEvents int
	for _, event := range events {
		if event.Kind == store.InteractionEventCommand {
			commandEvents++
		}
	}
	require.Equal(t, 1, commandEvents)
	viewer, err := env.ViewerStore.Get(viewerID, cfg.DayResetHour, time.Now())
	require.NoError(t, err)
	require.Zero(t, viewer.XP)
}

func TestConfig_WhenHideCommandMessages_ExpectPublicAndOverlaySettings(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)

	getRec := httptest.NewRecorder()
	env.Handler.ServeHTTP(getRec, httptest.NewRequest(http.MethodGet, "/api/config", nil))
	require.Equal(t, http.StatusOK, getRec.Code)

	var getPayload map[string]any
	require.NoError(t, json.Unmarshal(getRec.Body.Bytes(), &getPayload))
	require.Equal(t, false, getPayload["hide_command_messages"])

	srv := httptest.NewServer(env.Handler)
	t.Cleanup(srv.Close)

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws"
	conn, _, err := websocket.DefaultDialer.Dial(wsURL, nil)
	require.NoError(t, err)
	t.Cleanup(func() { _ = conn.Close() })

	time.Sleep(50 * time.Millisecond)

	body := strings.NewReader(`{
  "server_port": 17877,
  "hide_command_messages": true,
  "twitch": { "enabled": false, "channel": "" },
  "youtube": { "enabled": false, "oauth": { "client_id": "" } },
  "vk": { "enabled": false },
  "overlay": { "max_messages": 30, "message_ttl_seconds": 20 }
}`)
	patchRec := httptest.NewRecorder()
	patchReq := httptest.NewRequest(http.MethodPost, "/api/config/update", body)
	patchReq.Header.Set("Content-Type", "application/json")
	env.Handler.ServeHTTP(patchRec, patchReq)
	require.Equal(t, http.StatusOK, patchRec.Code)

	var patchPayload map[string]any
	require.NoError(t, json.Unmarshal(patchRec.Body.Bytes(), &patchPayload))
	require.Equal(t, true, patchPayload["hide_command_messages"])

	var overlaySettings map[string]any
	deadline := time.Now().Add(2 * time.Second)
	require.NoError(t, conn.SetReadDeadline(deadline))
	for time.Now().Before(deadline) {
		_, data, readErr := conn.ReadMessage()
		if readErr != nil {
			break
		}
		var frame map[string]any
		if json.Unmarshal(data, &frame) != nil {
			continue
		}
		if frame["type"] == "overlay_settings" {
			overlaySettings = frame
			break
		}
	}
	require.NotNil(t, overlaySettings)
	require.Equal(t, true, overlaySettings["hide_command_messages"])
	require.NotNil(t, overlaySettings["overlay"])
}

func TestConfig_HideCommandMessagesDefault_ExpectFalse(t *testing.T) {
	t.Parallel()

	cfg := config.Default()
	require.False(t, cfg.HideCommandMessages)
	require.False(t, cfg.HideCommandCooldownOverlay)
	public := cfg.Public()
	require.False(t, public.HideCommandMessages)
	require.False(t, public.HideCommandCooldownOverlay)
}

func TestConfig_WhenHideCommandCooldownOverlayInvalid_ExpectFieldError(t *testing.T) {
	t.Parallel()

	fields := config.ValidateIncomingJSONFields([]byte(`{"hide_command_cooldown_overlay":"yes"}`))
	require.Contains(t, fields, "hide_command_cooldown_overlay")
}

func TestRecentMessages_WhenCommandCooldown_ExpectCommandOutcomeRestore(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)
	installLeaderboardCommand(t, env.ViewerStore)

	publish := func(id string) {
		require.NoError(t, b.Publish(bus.ChatMessageReceived(bus.ChatMessage{
			ID:       id,
			Platform: "twitch",
			UserID:   "42",
			Username: "alice",
			Message:  "!scores",
		})))
	}
	publish("cmd-restore-1")
	publish("cmd-restore-2")

	require.Eventually(t, func() bool {
		rec := httptest.NewRecorder()
		env.Handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/messages/recent?limit=10", nil))
		if rec.Code != http.StatusOK {
			return false
		}
		var payload struct {
			Messages []struct {
				ID             string `json:"id"`
				CommandOutcome *struct {
					Trigger             string  `json:"trigger"`
					Status              string  `json:"status"`
					CooldownRemainingMs float64 `json:"cooldown_remaining_ms"`
				} `json:"command_outcome"`
			} `json:"messages"`
		}
		if json.Unmarshal(rec.Body.Bytes(), &payload) != nil {
			return false
		}
		var first, second *struct {
			ID             string `json:"id"`
			CommandOutcome *struct {
				Trigger             string  `json:"trigger"`
				Status              string  `json:"status"`
				CooldownRemainingMs float64 `json:"cooldown_remaining_ms"`
			} `json:"command_outcome"`
		}
		for i := range payload.Messages {
			switch payload.Messages[i].ID {
			case "cmd-restore-1":
				first = &payload.Messages[i]
			case "cmd-restore-2":
				second = &payload.Messages[i]
			}
		}
		if first == nil || second == nil || first.CommandOutcome == nil || second.CommandOutcome == nil {
			return false
		}
		return first.CommandOutcome.Status == "fired" &&
			second.CommandOutcome.Status == "cooldown" &&
			second.CommandOutcome.CooldownRemainingMs > 0
	}, 2*time.Second, 25*time.Millisecond)
}

func TestConfig_WhenStreamerDisplayName_ExpectPublicAndPersisted(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)

	getRec := httptest.NewRecorder()
	env.Handler.ServeHTTP(getRec, httptest.NewRequest(http.MethodGet, "/api/config", nil))
	require.Equal(t, http.StatusOK, getRec.Code)

	var getPayload map[string]any
	require.NoError(t, json.Unmarshal(getRec.Body.Bytes(), &getPayload))
	require.Equal(t, "", getPayload["streamer_display_name"])

	body := strings.NewReader(`{
  "server_port": 17877,
  "streamer_display_name": "  Jake  ",
  "twitch": { "enabled": false, "channel": "" },
  "youtube": { "enabled": false, "oauth": { "client_id": "" } },
  "vk": { "enabled": false },
  "overlay": { "max_messages": 30, "message_ttl_seconds": 20 }
}`)
	patchRec := httptest.NewRecorder()
	patchReq := httptest.NewRequest(http.MethodPost, "/api/config/update", body)
	patchReq.Header.Set("Content-Type", "application/json")
	env.Handler.ServeHTTP(patchRec, patchReq)
	require.Equal(t, http.StatusOK, patchRec.Code)

	var patchPayload map[string]any
	require.NoError(t, json.Unmarshal(patchRec.Body.Bytes(), &patchPayload))
	require.Equal(t, "Jake", patchPayload["streamer_display_name"])
}

func TestConfig_WhenStreamerDisplayNameOverlong_ExpectFieldError(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)

	overlong := strings.Repeat("a", 65)
	body := strings.NewReader(`{
  "server_port": 17877,
  "streamer_display_name": "` + overlong + `",
  "twitch": { "enabled": false, "channel": "" },
  "youtube": { "enabled": false, "oauth": { "client_id": "" } },
  "vk": { "enabled": false },
  "overlay": { "max_messages": 30, "message_ttl_seconds": 20 }
}`)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/config/update", body)
	req.Header.Set("Content-Type", "application/json")
	env.Handler.ServeHTTP(rec, req)
	require.Equal(t, http.StatusBadRequest, rec.Code)

	var payload map[string]any
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &payload))
	fields, ok := payload["fields"].(map[string]any)
	require.True(t, ok)
	require.Contains(t, fields, "streamer_display_name")
}

func TestCommandFire_WhenAliasHeate_ExpectCanonicalOutcomeAndCooldown(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)

	heat, err := env.ViewerStore.CreateCommand(store.CreateCommandInput{
		Action: store.CommandActionShowLeaderboard, Trigger: "heat",
		Aliases:         []string{"heate"},
		Enabled:         true,
		CooldownSeconds: 300,
		SplashTemplate:  "Hot!",
		Sound:           "chime",
		DurationMs:      5000,
	})
	require.NoError(t, err)

	publish := func(id, message string) {
		require.NoError(t, b.Publish(bus.ChatMessageReceived(bus.ChatMessage{
			ID:       id,
			Platform: "twitch",
			UserID:   "42",
			Username: "alice",
			Message:  message,
		})))
	}

	publish("heat-canonical", "!heat")
	publish("heat-alias", "!heate")

	require.Eventually(t, func() bool {
		rec := httptest.NewRecorder()
		env.Handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/messages/recent?limit=20", nil))
		if rec.Code != http.StatusOK {
			return false
		}
		var payload struct {
			Messages []struct {
				ID             string `json:"id"`
				IsCommand      bool   `json:"is_command"`
				CommandOutcome *struct {
					Trigger             string  `json:"trigger"`
					Status              string  `json:"status"`
					CooldownRemainingMs float64 `json:"cooldown_remaining_ms"`
				} `json:"command_outcome"`
			} `json:"messages"`
		}
		if json.Unmarshal(rec.Body.Bytes(), &payload) != nil {
			return false
		}
		var canonicalOK, aliasOK bool
		for _, msg := range payload.Messages {
			switch msg.ID {
			case "heat-canonical":
				canonicalOK = msg.IsCommand &&
					msg.CommandOutcome != nil &&
					msg.CommandOutcome.Status == "fired" &&
					msg.CommandOutcome.Trigger == heat.Trigger
			case "heat-alias":
				aliasOK = msg.IsCommand &&
					msg.CommandOutcome != nil &&
					msg.CommandOutcome.Status == "cooldown" &&
					msg.CommandOutcome.Trigger == heat.Trigger &&
					msg.CommandOutcome.CooldownRemainingMs > 0
			}
		}
		return canonicalOK && aliasOK
	}, 2*time.Second, 25*time.Millisecond)
}

func TestCommandFire_WhenUniqueTypoHeate_ExpectIsCommandAndCanonicalTrigger(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)

	_, err := env.ViewerStore.CreateCommand(store.CreateCommandInput{
		Action: store.CommandActionShowLeaderboard, Trigger: "heat",
		Enabled:        true,
		SplashTemplate: "Hot!",
		Sound:          "chime",
		DurationMs:     5000,
	})
	require.NoError(t, err)

	srv := httptest.NewServer(env.Handler)
	t.Cleanup(srv.Close)

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws"
	conn, _, err := websocket.DefaultDialer.Dial(wsURL, nil)
	require.NoError(t, err)
	t.Cleanup(func() { _ = conn.Close() })

	time.Sleep(50 * time.Millisecond)

	require.NoError(t, b.Publish(bus.ChatMessageReceived(bus.ChatMessage{
		ID:       "typo-heate",
		Platform: "twitch",
		UserID:   "42",
		Username: "alice",
		Message:  "!heate",
	})))

	var sawMessage bool
	var sawOutcome bool
	deadline := time.Now().Add(2 * time.Second)
	require.NoError(t, conn.SetReadDeadline(deadline))
	for time.Now().Before(deadline) {
		_, data, readErr := conn.ReadMessage()
		require.NoError(t, readErr, "expected WebSocket frame before deadline")
		var frame map[string]any
		if json.Unmarshal(data, &frame) != nil {
			continue
		}
		switch frame["type"] {
		case "message":
			if frame["id"] == "typo-heate" {
				sawMessage = true
				require.Equal(t, true, frame["is_command"])
			}
		case "command_outcome":
			if frame["message_id"] == "typo-heate" && frame["status"] == "fired" {
				sawOutcome = true
				require.Equal(t, "heat", frame["trigger"])
			}
		}
		if sawMessage && sawOutcome {
			return
		}
	}
	require.True(t, sawMessage, "expected message with is_command")
	require.True(t, sawOutcome, "expected fired command_outcome")
}

func TestCommandFire_WhenGoOrAmbiguousTypo_ExpectOrdinaryChat(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)

	_, err := env.ViewerStore.CreateCommand(store.CreateCommandInput{
		Action: store.CommandActionShowLeaderboard, Trigger: "heat",
		Enabled:        true,
		SplashTemplate: "Hot!",
		Sound:          "chime",
		DurationMs:     5000,
	})
	require.NoError(t, err)
	_, err = env.ViewerStore.CreateCommand(store.CreateCommandInput{
		Action: store.CommandActionShowLeaderboard, Trigger: "heal",
		Enabled:        true,
		SplashTemplate: "Heal!",
		Sound:          "chime",
		DurationMs:     5000,
	})
	require.NoError(t, err)

	publish := func(id, message string) {
		require.NoError(t, b.Publish(bus.ChatMessageReceived(bus.ChatMessage{
			ID:       id,
			Platform: "twitch",
			UserID:   "42",
			Username: "alice",
			Message:  message,
		})))
	}
	publish("cmd-go", "!go")
	publish("cmd-ambiguous", "!heam")

	require.Eventually(t, func() bool {
		rec := httptest.NewRecorder()
		env.Handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/messages/recent?limit=20", nil))
		if rec.Code != http.StatusOK {
			return false
		}
		var payload struct {
			Messages []struct {
				ID             string `json:"id"`
				IsCommand      bool   `json:"is_command"`
				CommandOutcome *struct {
					Trigger string `json:"trigger"`
				} `json:"command_outcome"`
			} `json:"messages"`
		}
		if json.Unmarshal(rec.Body.Bytes(), &payload) != nil {
			return false
		}
		var goMsg, ambMsg bool
		for _, msg := range payload.Messages {
			switch msg.ID {
			case "cmd-go":
				goMsg = !msg.IsCommand && msg.CommandOutcome == nil
			case "cmd-ambiguous":
				ambMsg = !msg.IsCommand && msg.CommandOutcome == nil
			}
		}
		return goMsg && ambMsg
	}, 2*time.Second, 25*time.Millisecond)
}

func TestRecentMessages_WhenHideCommandMessages_ExpectIsCommandOnRecent(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)
	installLeaderboardCommand(t, env.ViewerStore)

	cfg := env.ConfigStore.Snapshot()
	cfg.HideCommandMessages = true
	require.NoError(t, env.ConfigStore.Replace(cfg))

	time.Sleep(50 * time.Millisecond)

	require.NoError(t, b.Publish(bus.ChatMessageReceived(bus.ChatMessage{
		ID:       "msg-hello",
		Platform: "twitch",
		UserID:   "1",
		Username: "alice",
		Message:  "hello",
	})))
	require.NoError(t, b.Publish(bus.ChatMessageReceived(bus.ChatMessage{
		ID:       "msg-gg",
		Platform: "twitch",
		UserID:   "2",
		Username: "bob",
		Message:  "!scores",
	})))

	require.Eventually(t, func() bool {
		rec := httptest.NewRecorder()
		env.Handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/messages/recent?limit=10", nil))
		if rec.Code != http.StatusOK {
			return false
		}
		var payload struct {
			Messages []struct {
				ID        string `json:"id"`
				Message   string `json:"message"`
				IsCommand bool   `json:"is_command"`
			} `json:"messages"`
		}
		if json.Unmarshal(rec.Body.Bytes(), &payload) != nil {
			return false
		}
		if len(payload.Messages) < 2 {
			return false
		}

		var helloMsg, ggMsg *struct {
			ID        string `json:"id"`
			Message   string `json:"message"`
			IsCommand bool   `json:"is_command"`
		}
		for i := range payload.Messages {
			switch payload.Messages[i].ID {
			case "msg-hello":
				helloMsg = &payload.Messages[i]
			case "msg-gg":
				ggMsg = &payload.Messages[i]
			}
		}
		return helloMsg != nil && ggMsg != nil &&
			!helloMsg.IsCommand && ggMsg.IsCommand
	}, 2*time.Second, 25*time.Millisecond)
}

func TestScreenEffectCommandsOverlapAndSuppressActiveRepeats(t *testing.T) {
	b := bus.New(0)
	env := newTestEnv(t, b)
	density := 215
	for _, item := range []struct{ trigger, action string }{{"snow", store.CommandActionSnow}, {"frost", store.CommandActionFrost}} {
		_, err := env.ViewerStore.CreateCommand(store.CreateCommandInput{Trigger: item.trigger, Action: item.action, Enabled: true, DurationMs: 5000, DensityPct: &density})
		require.NoError(t, err)
	}
	client := &wsClient{hub: env.Hub, send: make(chan []byte, ClientSendBuffer)}
	env.Hub.register(client)
	t.Cleanup(func() { env.Hub.unregister(client) })
	for _, msg := range []struct{ id, user, command string }{{"1", "a", "!snow"}, {"2", "b", "!snow"}, {"3", "b", "!frost"}} {
		require.NoError(t, b.Publish(bus.ChatMessageReceived(bus.ChatMessage{ID: msg.id, Platform: "twitch", UserID: msg.user, Username: msg.user, Message: msg.command})))
	}
	var effects []string
	var reason string
	timeout := time.After(4 * time.Second)
	for {
		select {
		case data := <-client.send:
			var frame struct {
				Type, Effect, Reason string
				MessageID            string `json:"message_id"`
				Duration             int    `json:"duration_ms"`
				Density              int    `json:"effect_density_pct"`
				TimingSeed           int64  `json:"timing_seed"`
			}
			require.NoError(t, json.Unmarshal(data, &frame))
			if frame.Type == "command_outcome" && frame.MessageID == "2" {
				reason = frame.Reason
			}
			if frame.Type == "screen_effect" {
				require.Positive(t, frame.TimingSeed)
				effects = append(effects, frame.Effect)
				require.Equal(t, 5000, frame.Duration)
				require.Equal(t, density, frame.Density)
				if frame.Effect == store.CommandActionFrost {
					require.Equal(t, []string{store.CommandActionSnow, store.CommandActionFrost}, effects)
					require.Equal(t, "effect_active", reason)
					return
				}
			}
		case <-timeout:
			t.Fatal("missing screen effect")
		}
	}
}

func TestPhraseEffectUsesOrdinaryChatAndSharedPause(t *testing.T) {
	db := testViewerStore(t)
	cfg := testConfigStore(t)
	matcher := command.NewMatcher(db)
	v := NewViewerIngest(db, cfg, nil, matcher, nil, nil, nil)
	_, err := db.CreateCommand(store.CreateCommandInput{Trigger: "ny", Action: store.CommandActionFireworks, Enabled: true, DurationMs: 5000,
		PhraseRule: &store.PhraseRule{Enabled: true, AllowTypo: true, Groups: [][]string{{"с новым годом", "с наступающим"}, {"друзья"}}}})
	require.NoError(t, err)
	msg := bus.ChatMessage{Platform: "twitch", UserID: "alice", Username: "Alice", ID: "1", Message: "Друзья, с новым гоодм!"}
	for _, excluded := range []bus.ChatMessage{
		{Hidden: true}, {IsAIMessage: true}, {ServiceMessage: true}, {Badges: []string{"bot/1"}},
	} {
		excluded.Platform, excluded.UserID, excluded.Message, excluded.ID = msg.Platform, msg.UserID, msg.Message, msg.ID
		v.handleMessage(t.Context(), excluded)
		require.Empty(t, v.effectsUntil)
	}
	for _, text := range []string{"С новым годом!", "!x друзья с новым годом"} {
		other := msg
		other.Message = text
		v.handleMessage(t.Context(), other)
		require.Empty(t, v.effectsUntil)
	}
	v.handleMessage(t.Context(), msg)
	outcome, ok := matcher.MessageOutcome("twitch", "1")
	require.True(t, ok)
	require.Equal(t, "phrase_effect", outcome.Reason)
	require.Equal(t, store.CommandActionFireworks, outcome.ReasonLabel)
	require.False(t, v.effectsUntil[store.CommandActionFireworks].IsZero())
	delete(v.effectsUntil, store.CommandActionFireworks)
	msg.ID, msg.UserID = "2", "bob"
	v.handleMessage(t.Context(), msg)
	require.Empty(t, v.effectsUntil)
	msg.ID, msg.Message = "3", "!ny"
	v.handleMessage(t.Context(), msg)
	require.False(t, v.effectsUntil[store.CommandActionFireworks].IsZero())
}
