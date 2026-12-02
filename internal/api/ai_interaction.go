package api

import (
	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

func parseAIInteraction(line string, cfg config.Config, db *store.Store) (text, target string, matched bool) {
	text, target, matched = aimessage.ParseInteraction(line, cfg)
	if matched && target == "" && aimessage.HasSpeechConflict(db) {
		return "", "", false
	}
	return text, target, matched
}
