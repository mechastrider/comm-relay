package api

import (
	"strings"
	"unicode"

	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

func parseChatAIInteraction(msg bus.ChatMessage, cfg config.Config, db *store.Store) (text, target string, matched bool) {
	if priorityReaction(msg, cfg) {
		return "", "", false
	}
	text, target, matched, _ = classifyChatInteraction(msg, cfg, db)
	return text, target, matched
}

func classifyChatInteraction(msg bus.ChatMessage, cfg config.Config, db *store.Store) (text, target string, matched, natural bool) {
	line := strings.TrimSpace(msg.Message)
	threaded := false
	settings := cfg.AIMessages.ChatContext
	if (settings.TwitchQuote || settings.RecentMessages > 0) && msg.Platform == "twitch" && msg.ReplyToID != "" && msg.ReplyMention != "" {
		if i := strings.IndexFunc(line, unicode.IsSpace); i >= 0 && strings.EqualFold(line[:i], "@"+msg.ReplyMention) {
			line = strings.TrimSpace(line[i:])
			threaded = true
		}
	}
	text, target, matched = aimessage.ParseInteraction(line, cfg)
	if threaded && target == "" {
		return "", "", false, false
	}
	if matched && target == "" && aimessage.HasSpeechConflict(db) {
		return "", "", false, false
	}
	if !matched && hostCommand(line, cfg) != "" {
		return line, cfg.AIMessages.HostID, true, false
	}
	natural = matched && target != "" && !strings.HasPrefix(line, "!")
	if natural && (msg.ServiceMessage || hasBotBadge(msg.Badges)) {
		return "", "", false, false
	}
	return text, target, matched, natural
}

func priorityReaction(msg bus.ChatMessage, cfg config.Config) bool {
	return cfg.AIEnabled() && !msg.Hidden && !msg.ServiceMessage && !msg.IsAIMessage && !hasBotBadge(msg.Badges) &&
		aimessage.PriorityKeyword(msg.Message, cfg.AIMessages.KeywordRules) != nil
}

func fixedHostCommand(line string) bool {
	switch strings.ToLower(strings.TrimSpace(line)) {
	case "!hi", "!gg", "!bye":
		return true
	}
	return false
}

func hostCommand(line string, cfg config.Config) string {
	if fixedHostCommand(line) {
		token := strings.ToLower(strings.TrimSpace(line))[1:]
		if cfg.AIMessages.Reactions[token].Enabled {
			return token
		}
	}
	return ""
}
