package vk

import (
	"context"
	"log/slog"
	"time"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/connector/retry"
	"github.com/mechastrider/comm-relay/internal/connector/status"
	"github.com/mechastrider/comm-relay/internal/imagelink"
)

const (
	configPollInterval         = 2 * time.Second
	unrecognizedEventThreshold = 10
)

// Connector reads VK Live / VK Video chat via the public WebSocket API and publishes unified messages.
type Connector struct {
	bus       *bus.Bus
	store     *config.Store
	registry  *status.Registry
	newClient func(proxyCfg *config.SOCKS5Config) (chatClient, error)
}

// New creates a VK Live connector that reads settings from the config store.
func New(eventBus *bus.Bus, store *config.Store, registry *status.Registry) *Connector {
	return &Connector{
		bus:      eventBus,
		store:    store,
		registry: registry,
		newClient: func(proxyCfg *config.SOCKS5Config) (chatClient, error) {
			return newDefaultClient(proxyCfg)
		},
	}
}

// Run connects to VK Live chat until ctx is cancelled.
func (c *Connector) Run(ctx context.Context) error {
	clog.Info(ctx, "vk connector starting", slog.String("platform", platformVK))
	defer clog.Info(ctx, "vk connector stopped", slog.String("platform", platformVK))

	backoff := retry.NewBackoff(time.Second, 30*time.Second)
	attempt := 0

	for {
		if ctx.Err() != nil {
			return nil
		}

		vkCfg := c.store.Snapshot().VK
		cfg := c.store.Snapshot()
		proxyCfg := config.EffectiveSOCKS5(cfg.Network.SOCKS5, vkCfg.UseProxy)
		if !vkCfg.Enabled {
			c.setStatus(status.StateDisabled, "", "")
			backoff = backoff.Reset()
			attempt = 0
			if err := retry.Wait(ctx, configPollInterval); err != nil {
				return nil
			}
			continue
		}

		channel := normalizeChannel(vkCfg.Channel)
		if channel == "" {
			c.setStatus(status.StateError, "Set VK channel slug in admin.", "")
			if err := retry.Wait(ctx, configPollInterval); err != nil {
				return nil
			}
			continue
		}

		sessionCtx := clog.NewContext(ctx, slog.Default().With(
			slog.String("platform", platformVK),
			slog.String("channel", channel),
		))

		err := c.runSession(sessionCtx, channel, proxyCfg)
		if ctx.Err() != nil {
			return nil
		}

		if c.wasConnected() {
			attempt = 0
		}
		wait := backoff.Current()

		if err != nil {
			attempt++
			clog.Errorf(sessionCtx, "vk session ended: %w", err)
			detail := vkRetryDetail(err, attempt, wait)
			c.setStatus(status.StateReconnecting, detail, status.SanitizeError(err.Error()))
			clog.Warn(sessionCtx, "vk connector degraded",
				slog.Int("attempt", attempt),
				slog.Duration("retry_in", wait),
				slog.String("reason", detail),
			)
		} else {
			clog.Info(sessionCtx, "vk session ended")
			c.setStatus(status.StateReconnecting, status.RetryDetail("VK Live chat disconnected", 0, wait), "")
		}

		if err := retry.Wait(ctx, wait); err != nil {
			return nil
		}

		backoff = backoff.Next()
	}
}

func (c *Connector) wasConnected() bool {
	return c.registry != nil && c.registry.VK().State == status.StateConnected
}

func vkRetryDetail(err error, attempt int, wait time.Duration) string {
	reason := "VK Live chat connection failed"
	switch {
	case errors.Is(err, errChannelNotFound):
		reason = "VK channel not found; check the channel slug"
	case errors.Is(err, errNoWebSocketToken):
		reason = "VK Live chat token unavailable; the public chat API may have changed"
	case errors.Is(err, errWSRejected):
		reason = "VK Live rejected the chat connection; the public chat API may have changed"
	}

	return status.RetryDetail(reason, attempt, wait)
}

func (c *Connector) runSession(ctx context.Context, channel string, proxyCfg *config.SOCKS5Config) error {
	client, err := c.newClient(proxyCfg)
	if err != nil {
		return err
	}
	c.setStatus(status.StateConnecting, "", "")

	unrecognized := 0
	return client.RunSession(ctx, channel, func(raw []byte) {
		kind, eventType := ClassifyWSMessage(raw)
		switch kind {
		case wsPayloadChat:
			unrecognized = 0
			c.publishChat(ctx, channel, raw)
		case wsPayloadService:
			clog.Debug(ctx, "vk service event", slog.String("event_type", eventType))
		default:
			unrecognized++
			if unrecognized == 1 || unrecognized%unrecognizedEventThreshold == 0 {
				clog.Warn(ctx, "vk chat event not recognized",
					slog.String("payload", eventType),
					slog.Int("consecutive", unrecognized),
				)
			}
			if unrecognized >= unrecognizedEventThreshold {
				c.setStatus(status.StateConnected,
					"VK Live is sending unrecognized events; the public chat API may have changed. See server logs.", "")
			}
		}
	})
}

func (c *Connector) publishChat(ctx context.Context, channel string, raw []byte) {
	overlay := c.store.Snapshot().Overlay
	chatMsg, ok := MapWSMessage(raw, overlay.Emotes.VK)
	if !ok {
		clog.Debug(ctx, "vk chat message skipped", slog.String("reason", "empty or unsupported content"))
		return
	}

	chatMsg.Room = channel
	imagelink.Enrich(&chatMsg, overlay.ImagePreviews)
	if err := c.bus.Publish(bus.ChatMessageReceived(chatMsg)); err != nil {
		clog.Errorf(ctx, "publish vk message: %w", err)
		return
	}
	clog.Debug(ctx, "chat message published",
		slog.String("platform", platformVK),
		slog.String("message_id", chatMsg.ID),
		slog.String("user_id", chatMsg.UserID),
	)
	c.setStatus(status.StateConnected, "", "")
}

func (c *Connector) setStatus(state status.State, detail, lastError string) {
	if c.registry == nil {
		return
	}
	snap := c.registry.VK()
	snap.State = state
	snap.Detail = detail
	if lastError != "" {
		snap.LastError = lastError
	}
	if state == status.StateConnected {
		snap.LastError = ""
	}
	c.registry.SetVK(snap)
}
