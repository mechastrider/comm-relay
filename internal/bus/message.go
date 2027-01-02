package bus

import "time"

// ChatMessage is the unified chat payload produced by all platform connectors.
type ChatMessage struct {
	HistoryArrival time.Time `json:"-"` // Set only on the local history copy.
	Hidden         bool
	IsAIMessage    bool
	ID             string
	Platform       string
	UserID         string
	Username       string
	DisplayName    string
	Message        string
	Room           string // Platform-local chat identifier.
	ReplyToID      string
	ReplyMention   string // Login Twitch prepends in the reply composer.
	ServiceMessage bool
	Fragments      []MessageFragment
	AvatarURL      string
	Badges         []string
	Timestamp      time.Time
}
