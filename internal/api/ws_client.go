package api

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"

	"github.com/gorilla/websocket"
	"github.com/muonsoft/clog"
)

const (
	wsWriteWait  = 10 * time.Second
	wsPongWait   = 60 * time.Second
	wsPingPeriod = (wsPongWait * 9) / 10
)

type wsClient struct {
	localPlayer bool
	ctx         context.Context
	hub         *Hub
	conn        *websocket.Conn
	send        chan []byte
}

func (c *wsClient) readPump() {
	defer func() {
		if c.localPlayer && c.hub.player != nil {
			c.hub.player(c, "off", "")
		}
		c.hub.unregister(c)
		_ = c.conn.Close()
	}()

	c.conn.SetReadLimit(512)
	_ = c.conn.SetReadDeadline(time.Now().Add(wsPongWait))
	c.conn.SetPongHandler(func(string) error {
		return c.conn.SetReadDeadline(time.Now().Add(wsPongWait))
	})

	for {
		_, data, err := c.conn.ReadMessage()
		if err == nil && c.localPlayer && c.hub.player != nil {
			var f struct {
				Type  string
				Event string
				ID    string `json:"job_id"`
			}
			if json.Unmarshal(data, &f) == nil && f.Type == "ai_player" {
				c.hub.player(c, f.Event, f.ID)
			}
		}
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				clog.Debug(c.ctx, "websocket read closed", slog.Any("error", err))
			}
			return
		}
	}
}

func (c *wsClient) writePump() {
	ticker := time.NewTicker(wsPingPeriod)
	defer func() {
		ticker.Stop()
		_ = c.conn.Close()
	}()

	for {
		select {
		case payload, ok := <-c.send:
			_ = c.conn.SetWriteDeadline(time.Now().Add(wsWriteWait))
			if !ok {
				_ = c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}

			if err := c.conn.WriteMessage(websocket.TextMessage, payload); err != nil {
				clog.Warn(c.ctx, "websocket write failed",
					slog.String("frame_type", wireFrameType(payload)),
					slog.Any("error", err),
				)
				return
			}
		case <-ticker.C:
			_ = c.conn.SetWriteDeadline(time.Now().Add(wsWriteWait))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}
