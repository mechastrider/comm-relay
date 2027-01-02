package api

import (
	"context"
	"slices"
	"strings"
	"time"

	"github.com/muonsoft/clog"

	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/command"
	"github.com/mechastrider/comm-relay/internal/config"
)

const chatContextBytes = 3000

// CharacterChatContext selects context from the visible chat buffer at preparation time.
func (h *MessageHistory) CharacterChatContext(ctx context.Context, platform, messageID, sessionID string, settings config.AIChatContext) aimessage.ChatContext {
	if !settings.TwitchQuote && settings.RecentMessages == 0 || messageID == "" || sessionID == "" || h.viewerStore == nil {
		return aimessage.ChatContext{}
	}
	source, preceding, found := h.chatBefore(platform, messageID)
	external := platform == "external"
	if external {
		at, err := time.Parse(time.RFC3339Nano, messageID)
		if err != nil {
			return aimessage.ChatContext{}
		}
		source = bus.ChatMessage{Timestamp: at}
		h.mu.RLock()
		preceding = slices.Clone(h.messages)
		h.mu.RUnlock()
	} else if !found || source.Room == "" {
		clog.Debug(ctx, "chat context source unavailable", "platform", platform, "message_id", messageID)
		return aimessage.ChatContext{}
	}
	streamStart, err := h.viewerStore.SessionStartedAt(ctx, sessionID)
	if err != nil {
		clog.Errorf(ctx, "read AI chat context boundary: %w", err)
		return aimessage.ChatContext{}
	}
	if source.Timestamp.Before(streamStart) {
		return aimessage.ChatContext{}
	}

	eligible := func(msg bus.ChatMessage) bool {
		if (external && msg.HistoryArrival.After(source.Timestamp)) || msg.ID == "" || msg.ID == source.ID || (!external && (msg.Platform != source.Platform || msg.Room != source.Room)) ||
			msg.UserID == "" || msg.Hidden || msg.IsAIMessage || msg.ServiceMessage ||
			msg.Timestamp.Before(streamStart) || msg.Timestamp.After(source.Timestamp) {
			return false
		}
		line := strings.TrimSpace(msg.Message)
		if line == "" || strings.HasPrefix(line, "!") {
			return false
		}
		hidden, lookupErr := h.viewerStore.ChatHidden(msg.Platform, msg.UserID)
		if lookupErr != nil {
			clog.Errorf(ctx, "check AI chat context visibility: %w", lookupErr)
		}
		return lookupErr == nil && !hidden
	}
	if settings.TwitchQuote && source.Platform == "twitch" && source.ReplyToID != "" {
		for _, msg := range slices.Backward(preceding) {
			if msg.ID == source.ReplyToID && eligible(msg) {
				quote := chatContextLine(msg)
				if chatContextSize(quote) <= chatContextBytes {
					return aimessage.ChatContext{Quote: &quote}
				}
			}
		}
		clog.Debug(ctx, "Twitch reply context unavailable", "message_id", messageID, "parent_message_id", source.ReplyToID)
	}
	if settings.RecentMessages <= 0 {
		return aimessage.ChatContext{}
	}

	cutoff := source.Timestamp.Add(-time.Duration(settings.RecentWindowSeconds) * time.Second)
	slices.SortStableFunc(preceding, func(a, b bus.ChatMessage) int { return a.Timestamp.Compare(b.Timestamp) })
	var recent []aimessage.ChatLine
	remaining := chatContextBytes
	for _, msg := range slices.Backward(preceding) {
		if msg.Timestamp.Before(cutoff) || len(recent) >= settings.RecentMessages {
			break
		}
		if !eligible(msg) {
			continue
		}
		line := chatContextLine(msg)
		if external {
			line.Platform = msg.Platform
		}
		if size := chatContextSize(line) + len(line.Platform); size <= remaining {
			recent = append(recent, line)
			remaining -= size
		}
	}
	slices.Reverse(recent)
	return aimessage.ChatContext{Recent: recent}
}

func chatContextLine(msg bus.ChatMessage) aimessage.ChatLine {
	return aimessage.ChatLine{
		Author: command.DisplayName(msg.Username, msg.DisplayName),
		Text:   msg.Message,
	}
}

func chatContextSize(line aimessage.ChatLine) int {
	return len(line.Author) + len(line.Text) + 32
}
