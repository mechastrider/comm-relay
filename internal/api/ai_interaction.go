package api

import (
	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

func parseAIInteraction(line string, cfg config.Config, db *store.Store) (text, target string, matched bool) {
	if _, ok := aimessage.Parse(line); ok && aimessage.HasSpeechConflict(db) {
		return "", "", false
	}
	return aimessage.ParseInteraction(line, cfg)
}
