package api

import (
	"strings"

	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

func parseAIInteraction(line string, cfg config.Config, db *store.Store) (text, target string, matched bool) {
	text, target, matched = aimessage.ParseInteraction(line, cfg)
	if matched && target == "" && aimessage.HasSpeechConflict(db) {
		return "", "", false
	}
	if !matched && hostCommand(line, cfg) != "" {
		return strings.TrimSpace(line), cfg.AIMessages.HostID, true
	}
	return text, target, matched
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
