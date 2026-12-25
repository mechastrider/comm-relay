package api

import (
	"context"
	"encoding/json"
	"sync"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/command"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/leaderboard"
	"github.com/mechastrider/comm-relay/internal/observability"
	"github.com/mechastrider/comm-relay/internal/recap"
	"github.com/mechastrider/comm-relay/internal/store"
)

// ClientSendBuffer is the per-client outbound queue capacity before messages are dropped.
const ClientSendBuffer = 64

// Hub broadcasts chat events to connected WebSocket clients.
type Hub struct {
	player      func(any, string, string)
	staging     bool
	deferred    [][]byte
	mu          sync.Mutex
	clients     map[*wsClient]struct{}
	bus         *bus.Bus
	matcher     *command.Matcher
	cfgStore    *config.Store
	viewerStore *store.Store
	visibility  *leaderboard.Controller
	contracts   *viewerContractPresentation
	recap       *recap.Controller
}

// NewHub creates a WebSocket hub bound to the shared event bus.
func NewHub(b *bus.Bus, matcher *command.Matcher, cfgStore *config.Store, viewerStore *store.Store) (*Hub, error) {
	if b == nil {
		return nil, errors.New("event bus is required")
	}

	return &Hub{
		clients:     make(map[*wsClient]struct{}),
		bus:         b,
		matcher:     matcher,
		cfgStore:    cfgStore,
		viewerStore: viewerStore,
	}, nil
}

// Run consumes bus events and broadcasts them to connected clients until context cancellation.
func (h *Hub) Run(ctx context.Context) {
	events, unsub := h.bus.Subscribe("websocket-hub")
	defer unsub()

	for {
		select {
		case <-ctx.Done():
			return
		case ev, ok := <-events:
			if !ok {
				return
			}
			switch ev.Type {
			case bus.EventChatMessageReceived:
				if !ev.Message.Hidden {
					h.handleChatMessage(ctx, ev.Message)
				}
			case bus.EventLeaderboardVisibilityChanged:
				h.handleLeaderboardVisibility(ctx, ev.LeaderboardVisibility)
			}
		}
	}
}

func (h *Hub) handleLeaderboardVisibility(ctx context.Context, snapshot leaderboard.Snapshot) {
	payload, err := leaderboardVisibilityWirePayload(snapshot)
	if err != nil {
		clog.Errorf(ctx, "leaderboard visibility wire payload: %w", err)
		return
	}
	h.broadcast(payload)
	h.syncActiveContractVisibility(ctx, snapshot.Visible)
}

func (h *Hub) syncActiveContractVisibility(ctx context.Context, visible bool) {
	h.mu.Lock()
	presentation := h.contracts
	h.mu.Unlock()
	if presentation == nil {
		return
	}

	snapshot, changed := presentation.SetVisible(visible)
	if !changed {
		return
	}
	payload, err := viewerContractStateWirePayload(snapshot)
	if err != nil {
		clog.Errorf(ctx, "viewer contract state wire payload: %w", err)
		return
	}
	h.Broadcast(payload)
}

// SetLeaderboardVisibility supplies authoritative snapshots for new production clients.
func (h *Hub) SetLeaderboardVisibility(controller *leaderboard.Controller) {
	h.mu.Lock()
	h.visibility = controller
	h.mu.Unlock()
}

// SetStreamRecapController supplies authoritative recap state for new production clients.
func (h *Hub) SetStreamRecapController(controller *recap.Controller) {
	h.mu.Lock()
	h.recap = controller
	h.mu.Unlock()
}

// BroadcastStreamRecapState publishes recap visibility to production clients only.
func (h *Hub) BroadcastStreamRecapState(state recap.State) {
	payload, err := streamRecapStateWirePayload(state)
	if err != nil {
		clog.Errorf(context.Background(), "stream recap state wire payload: %w", err)
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	broadcastClients(h.clients, payload)
}

// SetViewerContractPresentation supplies authoritative snapshots for new production clients.
func (h *Hub) SetViewerContractPresentation(presentation *viewerContractPresentation) {
	h.mu.Lock()
	h.contracts = presentation
	h.mu.Unlock()
}

func (h *Hub) handleChatMessage(ctx context.Context, msg bus.ChatMessage) {
	msg = fillChatMessageAvatar(h.viewerStore, h.cfgStore, msg)

	var matchedCmd *store.Command
	if h.matcher != nil {
		if cmd, ok := h.matcher.Lookup(msg.Message); ok {
			matchedCmd = cmd
		}
	}

	isCommand := matchedCmd != nil
	if h.cfgStore != nil {
		_, _, msg.IsAIMessage = parseChatAIInteraction(msg, h.cfgStore.Snapshot(), h.viewerStore)
		isCommand = isCommand || msg.IsAIMessage
	}
	payload, err := chatMessageWirePayload(msg, isCommand)
	if err != nil {
		clog.Errorf(ctx, "chat wire payload: %w", err)
		return
	}

	h.broadcast(payload)
}

func (h *Hub) register(c *wsClient) {
	h.mu.Lock()
	visibility, contracts, recapController := h.visibility, h.contracts, h.recap
	h.mu.Unlock()
	if visibility != nil {
		ctx := c.ctx
		if ctx == nil {
			ctx = context.Background()
		}
		// Reconcile deadlines before queuing the reconnect snapshot. A
		// transition racing this call is still delivered by broadcast.
		_, _ = visibility.Snapshot(ctx)
	}

	h.mu.Lock()
	defer h.mu.Unlock()

	h.clients[c] = struct{}{}
	if h.staging {
		select {
		case c.send <- []byte(`{"type":"scene_hold"}`):
		default:
			observability.Default.RecordWebSocketDrop("scene_hold")
		}
	}
	if visibility != nil {
		payload, err := leaderboardVisibilityWirePayload(visibility.Current())
		if err == nil {
			select {
			case c.send <- payload:
			default:
			}
		}
	}
	if contracts != nil {
		payload, err := viewerContractStateWirePayload(contracts.Current())
		if err == nil {
			select {
			case c.send <- payload:
			default:
				observability.Default.RecordWebSocketDrop(wireViewerContractStateType)
			}
		}
	}
	if recapController != nil {
		payload, err := streamRecapStateWirePayload(recapController.Current())
		if err == nil {
			select {
			case c.send <- payload:
			default:
				observability.Default.RecordWebSocketDrop(wireStreamRecapStateType)
			}
		}
	}
}

func (h *Hub) unregister(c *wsClient) {
	h.mu.Lock()
	if _, ok := h.clients[c]; ok {
		delete(h.clients, c)
		close(c.send)
	}
	h.mu.Unlock()
}

// ClientCount returns the number of connected WebSocket clients.
func (h *Hub) ClientCount() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.clients)
}

func (h *Hub) broadcast(payload []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()

	switch wireFrameType(payload) {
	case "scene_hold":
		h.staging = true
	case "scene_end":
		h.staging = false
		broadcastClients(h.clients, payload)
		for _, frame := range h.deferred {
			broadcastClients(h.clients, frame)
		}
		h.deferred = nil
		return
	case "screen_effect", "level_voice", "alert", "viewer_progression":
		if h.staging && h.deferPresentation(payload) {
			return
		}
	}
	broadcastClients(h.clients, payload)
}

// deferPresentation only affects public presentation, after progression has committed.
func (h *Hub) deferPresentation(payload []byte) bool {
	var f struct {
		Type   string
		Source string
		Scene  bool
	}
	if json.Unmarshal(payload, &f) != nil || f.Scene {
		return false
	}
	policy := config.ScenePolicy{}
	if h.cfgStore != nil {
		policy = h.cfgStore.Snapshot().AIMessages.ScenePolicy
	}
	if (f.Type == "viewer_progression" && !policy.DropProgress) || ((f.Source == "award" || f.Source == "contract") && !policy.DropAwards) {
		if len(h.deferred) < 20 {
			h.deferred = append(h.deferred, payload)
		} else {
			observability.Default.RecordWebSocketDrop(f.Type)
		}
	} else {
		clog.Debug(context.Background(), "Skipped background presentation during scene", "type", f.Type, "source", f.Source)
	}
	return true
}

func broadcastClients(clients map[*wsClient]struct{}, payload []byte) {
	frameType := wireFrameType(payload)
	for c := range clients {
		select {
		case c.send <- payload:
		default:
			observability.Default.RecordWebSocketDrop(frameType)
		}
	}
}

// Broadcast sends a JSON payload to all connected WebSocket clients.
func (h *Hub) Broadcast(payload []byte) {
	h.broadcast(payload)
}
