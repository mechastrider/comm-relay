package api

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

func TestCharacterChatContext_WhenQuoteDeleted_ExpectEligibleRecentMessagesWithinConfiguredWindow(t *testing.T) {
	t.Parallel()
	db := testViewerStore(t)
	history := NewMessageHistory(0)
	history.SetViewerStore(db)
	now := time.Now().UTC()
	require.NoError(t, db.StartSession(now.Add(-10*time.Minute)))
	session, err := db.CurrentSessionID()
	require.NoError(t, err)

	line := func(id, text string, age time.Duration) bus.ChatMessage {
		return bus.ChatMessage{ID: id, Platform: "twitch", Room: "room", Message: text, UserID: id, DisplayName: id, Timestamp: now.Add(-age)}
	}
	history.record(line("last-stream", "Previous stream", 11*time.Minute))
	history.record(line("gone", "The exact parent", 75*time.Second))
	history.record(line("long-delay", "Waiting at the gate", 90*time.Second))
	history.record(line("recent", "The north gate", 20*time.Second))
	history.record(line("command", "!say Check the gate", 15*time.Second))
	hidden := line("hidden", "Hidden viewer", 12*time.Second)
	history.record(hidden)
	require.NoError(t, db.SetChatHidden(store.ChatAccount{Platform: hidden.Platform, UserID: hidden.UserID}, true))
	otherRoom := line("elsewhere", "Different room", 10*time.Second)
	otherRoom.Room = "other"
	history.record(otherRoom)
	service := line("service", "Channel notification", 8*time.Second)
	service.ServiceMessage = true
	history.record(service)
	request := line("request", "!jake I saw it too", 0)
	request.ReplyToID = "gone"
	history.record(request)
	history.record(line("later", "Backfilled after the request", 5*time.Second))

	settings := config.AIChatContext{TwitchQuote: true, RecentMessages: 5, RecentWindowSeconds: 60}
	context := history.CharacterChatContext(t.Context(), request.Platform, request.ID, session, settings)
	require.Equal(t, aimessage.ChatContext{Quote: &aimessage.ChatLine{Author: "gone", Text: "The exact parent"}}, context)

	require.True(t, history.Delete("twitch", "gone"))
	settings.RecentWindowSeconds = 120
	context = history.CharacterChatContext(t.Context(), request.Platform, request.ID, session, settings)
	require.Equal(t, aimessage.ChatContext{Recent: []aimessage.ChatLine{
		{Author: "long-delay", Text: "Waiting at the gate"},
		{Author: "recent", Text: "The north gate"},
	}}, context)

	settings.RecentWindowSeconds = 60
	context = history.CharacterChatContext(t.Context(), request.Platform, request.ID, session, settings)
	require.Equal(t, aimessage.ChatContext{Recent: []aimessage.ChatLine{{Author: "recent", Text: "The north gate"}}}, context)
}

func TestChatAIInteraction_WhenTwitchPrependsThreadAuthor_ExpectCharacterAddress(t *testing.T) {
	t.Parallel()
	cfg := config.Default()
	cfg.AIMessages.Commands = []config.AICommand{{Enabled: true, Trigger: "jake", CharacterID: "jake"}}
	msg := bus.ChatMessage{Platform: "twitch", ReplyToID: "parent", ReplyMention: "thread_author", Message: "@thread_author !jake I saw it too"}

	_, _, matched := parseChatAIInteraction(msg, *cfg, nil)
	require.False(t, matched)

	cfg.AIMessages.ChatContext.TwitchQuote = true
	text, target, matched := parseChatAIInteraction(msg, *cfg, nil)
	require.True(t, matched)
	require.Equal(t, "jake", target)
	require.Equal(t, "I saw it too", text)
}

func TestExternalChatUsesVisiblePlatforms(t *testing.T) {
	db := testViewerStore(t)
	h := NewMessageHistory(0)
	h.SetViewerStore(db)
	now := time.Now().UTC()
	require.NoError(t, db.StartSession(now.Add(-time.Minute)))
	session, err := db.CurrentSessionID()
	require.NoError(t, err)
	for _, p := range []string{"twitch", "youtube", "vk"} {
		h.record(bus.ChatMessage{Platform: p, ID: p, UserID: p, Message: "Hello", Hidden: p == "vk", Timestamp: now.Add(-time.Second)})
	}
	settings := config.AIChatContext{RecentMessages: 5, RecentWindowSeconds: 60}
	at := time.Now().UTC()
	h.record(bus.ChatMessage{Platform: "twitch", ID: "backfill", UserID: "other", Message: "Late", Timestamp: now.Add(-time.Second)})
	recent := h.CharacterChatContext(t.Context(), "external", at.Format(time.RFC3339Nano), session, settings).Recent
	require.Len(t, recent, 2)
	require.Equal(t, "twitch", recent[0].Platform)
	require.Equal(t, "youtube", recent[1].Platform)
}

func TestNaturalAddress_ThreadAndNonViewerMessages(t *testing.T) {
	t.Parallel()
	cfg := config.Default()
	cfg.AIMessages.ChatContext.TwitchQuote = true
	cfg.AIMessages.Characters = []config.AICharacter{{ID: "jake", ChatAddress: &config.ChatAddress{Enabled: true, Names: []string{"Джейк"}}}}
	msg := bus.ChatMessage{Platform: "twitch", ReplyToID: "parent", ReplyMention: "author", Message: "@author Джейк, привет"}
	text, target, matched, natural := classifyChatInteraction(msg, *cfg, nil)
	require.True(t, matched && natural)
	require.Equal(t, "jake", target)
	require.Equal(t, "привет", text)
	msg.Badges = []string{"bot/1"}
	_, _, matched = parseChatAIInteraction(msg, *cfg, nil)
	require.False(t, matched)
	msg.Badges = nil
	msg.ServiceMessage = true
	_, _, matched = parseChatAIInteraction(msg, *cfg, nil)
	require.False(t, matched)
}
