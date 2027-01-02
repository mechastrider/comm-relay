package api

import (
	"slices"
	"sync"
	"time"

	"github.com/mechastrider/comm-relay/internal/aimessage"

	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

const defaultRecentMessageCapacity = 100

// MessageHistory keeps the most recent chat messages for admin and OBS dock clients.
type MessageHistory struct {
	// Serialize simulator ingestion with resets, including queued messages.
	simulationMu   sync.Mutex
	resetAt        map[string]time.Time
	mu             sync.RWMutex
	OnHidden       func()
	hiddenMessages []bus.ChatMessage
	messages       []bus.ChatMessage
	capacity       int
	viewerStore    *store.Store
	cfgStore       *config.Store
}

// NewMessageHistory creates a bounded in-memory message buffer.
func NewMessageHistory(capacity int) *MessageHistory {
	if capacity <= 0 {
		capacity = defaultRecentMessageCapacity
	}

	return &MessageHistory{
		messages: make([]bus.ChatMessage, 0, capacity),
		capacity: capacity,
	}
}

// SetViewerStore wires the viewer store used to resolve empty chat avatars.
func (h *MessageHistory) SetViewerStore(viewerStore *store.Store) {
	h.viewerStore = viewerStore
}

// SetConfigStore wires the config store used for custom portrait resolution.
func (h *MessageHistory) SetConfigStore(cfgStore *config.Store) {
	h.cfgStore = cfgStore
}

func (h *MessageHistory) record(msg bus.ChatMessage) {
	h.append(msg)
	if msg.Hidden && h.OnHidden != nil {
		h.OnHidden()
	}
}

func (h *MessageHistory) append(msg bus.ChatMessage) {
	if msg.Hidden {
		h.mu.Lock()
		defer h.mu.Unlock()
		h.hiddenMessages = append(h.hiddenMessages, msg)
		if len(h.hiddenMessages) > h.capacity {
			h.hiddenMessages = h.hiddenMessages[1:]
		}
		return
	}
	if h.cfgStore != nil {
		_, _, msg.IsAIMessage = parseChatAIInteraction(msg, h.cfgStore.Snapshot(), h.viewerStore)
	}
	msg = fillChatMessageAvatar(h.viewerStore, h.cfgStore, msg)

	h.mu.Lock()
	defer h.mu.Unlock()

	msg.HistoryArrival = time.Now()
	h.messages = append(h.messages, msg)
	if len(h.messages) > h.capacity {
		h.messages = h.messages[len(h.messages)-h.capacity:]
	}
}

// chatBefore returns the retained trigger and its preceding visible messages.
func (h *MessageHistory) chatBefore(platform, id string) (bus.ChatMessage, []bus.ChatMessage, bool) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for i := len(h.messages) - 1; i >= 0; i-- {
		msg := h.messages[i]
		if msg.Platform == platform && msg.ID == id {
			return msg, slices.Clone(h.messages[:i]), true
		}
	}
	return bus.ChatMessage{}, nil, false
}

// Delete removes a message identified by its platform and source message ID.
func (h *MessageHistory) Delete(platform, id string) bool {
	if platform == "" || id == "" {
		return false
	}

	h.mu.Lock()
	defer h.mu.Unlock()

	for _, buffer := range []*[]bus.ChatMessage{&h.messages, &h.hiddenMessages} {
		for index, msg := range *buffer {
			if msg.Platform == platform && msg.ID == id {
				*buffer = slices.Delete(*buffer, index, index+1)
				return true
			}
		}
	}

	return false
}

// Recent returns up to limit newest messages in chronological order.
func (h *MessageHistory) Recent(limit int) []adminMessage {
	if limit <= 0 {
		limit = 20
	}

	h.mu.RLock()
	defer h.mu.RUnlock()

	start := 0
	if len(h.messages) > limit {
		start = len(h.messages) - limit
	}

	out := make([]adminMessage, 0, len(h.messages)-start)
	for _, msg := range h.messages[start:] {
		out = append(out, adminMessageFromChat(msg))
	}

	return out
}

func (h *MessageHistory) recentHidden() []adminMessage {
	h.mu.RLock()
	defer h.mu.RUnlock()
	out := make([]adminMessage, 0, len(h.hiddenMessages))
	for _, m := range h.hiddenMessages {
		out = append(out, adminMessageFromChat(m))
	}
	return out
}

type commandOutcomeJSON struct {
	Trigger             string `json:"trigger"`
	Status              string `json:"status"`
	CooldownRemainingMs int    `json:"cooldown_remaining_ms"`
	Reason              string `json:"reason,omitempty"`
	ReasonLabel         string `json:"reason_label,omitempty"`
}

type adminMessage struct {
	Hidden          bool                    `json:"hidden,omitempty"`
	AIStatus        *aimessage.PublicStatus `json:"ai_status,omitempty"`
	AIDisplayText   string                  `json:"ai_display_text,omitempty"`
	AIState         string                  `json:"ai_state,omitempty"`
	IsAIMessage     bool                    `json:"is_ai_message,omitempty"`
	ID              string                  `json:"id,omitempty"`
	Platform        string                  `json:"platform"`
	UserID          string                  `json:"user_id,omitempty"`
	Username        string                  `json:"username"`
	DisplayName     string                  `json:"display_name,omitempty"`
	Message         string                  `json:"message"`
	Fragments       []bus.MessageFragment   `json:"fragments,omitempty"`
	AvatarURL       string                  `json:"avatar_url,omitempty"`
	Timestamp       string                  `json:"timestamp"`
	IsCommand       bool                    `json:"is_command,omitempty"`
	CommandOutcome  *commandOutcomeJSON     `json:"command_outcome,omitempty"`
	GrantedAwardIDs []string                `json:"granted_award_ids,omitempty"`
}

func adminMessageFromChat(msg bus.ChatMessage) adminMessage {
	ts := msg.Timestamp
	if ts.IsZero() {
		ts = time.Now().UTC()
	}

	return adminMessage{
		Hidden: msg.Hidden, IsAIMessage: msg.IsAIMessage,
		ID:          msg.ID,
		Platform:    msg.Platform,
		UserID:      msg.UserID,
		Username:    msg.Username,
		DisplayName: msg.DisplayName,
		Message:     msg.Message,
		Fragments:   msg.Fragments,
		AvatarURL:   msg.AvatarURL,
		Timestamp:   ts.UTC().Format(time.RFC3339),
	}
}
