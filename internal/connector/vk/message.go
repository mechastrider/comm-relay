package vk

import (
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/mechastrider/comm-relay/internal/bus"
)

const platformVK = "vk"

type wsChatMessage struct {
	ID        int64 `json:"id"`
	CreatedAt int64 `json:"createdAt"`
	Author    struct {
		ID                 int64  `json:"id"`
		DisplayName        string `json:"displayName"`
		IsChatModerator    bool   `json:"isChatModerator"`
		IsChannelModerator bool   `json:"isChannelModerator"`
		AvatarURL          string `json:"avatarUrl"`
		Roles              []struct {
			Name string `json:"name"`
		} `json:"roles"`
	} `json:"author"`
	Data []contentBlock `json:"data"`
}

type wsEnvelope struct {
	Connect   json.RawMessage `json:"connect"`
	Subscribe json.RawMessage `json:"subscribe"`
	Reply     json.RawMessage `json:"reply"`
	Ping      json.RawMessage `json:"ping"`
	Pong      json.RawMessage `json:"pong"`
	Push      struct {
		Pub struct {
			Data struct {
				Type string          `json:"type"`
				Data json.RawMessage `json:"data"`
			} `json:"data"`
		} `json:"pub"`
	} `json:"push"`
}

type contentBlock struct {
	Type        string `json:"type"`
	Content     string `json:"content"`
	DisplayName string `json:"displayName"`
	ID          string `json:"id"`
	Name        string `json:"name"`
	SmallURL    string `json:"smallUrl"`
	MediumURL   string `json:"mediumUrl"`
	LargeURL    string `json:"largeUrl"`
	IsAnimated  bool   `json:"isAnimated"`
}

type wsPayloadKind int

const (
	wsPayloadService wsPayloadKind = iota
	wsPayloadChat
	wsPayloadUnknown
)

func parseWSMessage(raw []byte) (wsChatMessage, wsPayloadKind, string) {
	var frame wsEnvelope
	var msg wsChatMessage
	if err := json.Unmarshal(raw, &frame); err != nil {
		return msg, wsPayloadUnknown, "invalid_payload"
	}
	event := frame.Push.Pub.Data
	switch event.Type {
	case "message":
		if err := json.Unmarshal(event.Data, &msg); err != nil || msg.Data == nil {
			return msg, wsPayloadUnknown, "invalid_message"
		}
		return msg, wsPayloadChat, "message"
	case "system", "message_deleted":
		return msg, wsPayloadService, event.Type
	case "":
		if len(frame.Connect) > 0 || len(frame.Subscribe) > 0 || len(frame.Reply) > 0 || len(frame.Ping) > 0 || len(frame.Pong) > 0 {
			return msg, wsPayloadService, "protocol"
		}
		return msg, wsPayloadUnknown, "unrecognized"
	default:
		return msg, wsPayloadUnknown, "unknown_type"
	}
}

// MapWSMessage converts a VK Live WebSocket chat payload to the unified chat model.
func MapWSMessage(raw []byte, vkEmotesEnabled bool) (bus.ChatMessage, bool) {
	frame, kind, _ := parseWSMessage(raw)
	if kind != wsPayloadChat {
		return bus.ChatMessage{}, false
	}
	return frame.mapChat(vkEmotesEnabled)
}

func (payload *wsChatMessage) mapChat(vkEmotesEnabled bool) (bus.ChatMessage, bool) {
	content := buildMessageContent(payload.Data, vkEmotesEnabled)
	text := strings.TrimSpace(content.message)
	if text == "" {
		return bus.ChatMessage{}, false
	}

	ts := time.Unix(payload.CreatedAt, 0).UTC()
	if payload.CreatedAt == 0 {
		ts = time.Now().UTC()
	}

	id := strconv.FormatInt(payload.ID, 10)
	if id == "0" {
		id = fmt.Sprintf("vk-%d-%s", payload.Author.ID, ts.Format(time.RFC3339Nano))
	}

	displayName := strings.TrimSpace(payload.Author.DisplayName)
	if displayName == "" {
		displayName = strconv.FormatInt(payload.Author.ID, 10)
	}

	return bus.ChatMessage{
		ID:          id,
		Platform:    platformVK,
		UserID:      strconv.FormatInt(payload.Author.ID, 10),
		Username:    displayName,
		DisplayName: displayName,
		Message:     text,
		Fragments:   content.fragments,
		AvatarURL:   strings.TrimSpace(payload.Author.AvatarURL),
		Badges:      authorBadges(payload.Author),
		Timestamp:   ts,
	}, true
}

func parseTextContent(content string) string {
	content = strings.TrimSpace(content)
	if content == "" {
		return ""
	}
	if !strings.HasPrefix(content, "[") {
		return content
	}

	var raw []json.RawMessage
	if err := json.Unmarshal([]byte(content), &raw); err != nil || len(raw) == 0 {
		return content
	}

	var first string
	if err := json.Unmarshal(raw[0], &first); err != nil {
		return content
	}

	if vkStructuredTextPayload(raw) {
		return first
	}

	var parts []string
	allStrings := true
	for _, item := range raw {
		var part string
		if err := json.Unmarshal(item, &part); err != nil {
			allStrings = false
			break
		}
		parts = append(parts, part)
	}
	if allStrings {
		return strings.Join(parts, "")
	}

	return first
}

// vkStructuredTextPayload detects [text, style, attachments?] payloads from VK Live chat.
func vkStructuredTextPayload(raw []json.RawMessage) bool {
	if len(raw) < 2 {
		return false
	}

	var style string
	if err := json.Unmarshal(raw[1], &style); err != nil || !isVkTextStyle(style) {
		return false
	}

	if len(raw) >= 3 {
		var nested []json.RawMessage
		if json.Unmarshal(raw[2], &nested) == nil {
			return true
		}
		var obj map[string]json.RawMessage
		if json.Unmarshal(raw[2], &obj) == nil {
			return true
		}
	}

	return true
}

func isVkTextStyle(style string) bool {
	switch style {
	case "unstyled", "styled":
		return true
	default:
		return false
	}
}

func authorBadges(author struct {
	ID                 int64  `json:"id"`
	DisplayName        string `json:"displayName"`
	IsChatModerator    bool   `json:"isChatModerator"`
	IsChannelModerator bool   `json:"isChannelModerator"`
	AvatarURL          string `json:"avatarUrl"`
	Roles              []struct {
		Name string `json:"name"`
	} `json:"roles"`
}) []string {
	var badges []string
	if author.IsChannelModerator {
		badges = append(badges, "moderator")
	}
	if author.IsChatModerator {
		badges = append(badges, "chat_moderator")
	}
	for _, role := range author.Roles {
		name := strings.TrimSpace(role.Name)
		if name != "" {
			badges = append(badges, name)
		}
	}
	return badges
}

func normalizeChannel(channel string) string {
	channel = strings.TrimSpace(channel)
	channel = strings.TrimPrefix(channel, "@")
	channel = strings.TrimPrefix(channel, "/")
	return strings.ToLower(channel)
}
