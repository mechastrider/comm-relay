package youtube

import (
	"strings"
	"time"

	"google.golang.org/api/youtube/v3"

	"github.com/mechastrider/comm-relay/internal/bus"
)

// MapLiveChatMessage converts a YouTube Live Chat API message to the unified chat model.
func MapLiveChatMessage(item *youtube.LiveChatMessage) bus.ChatMessage {
	ts := time.Now().UTC()
	if item.Snippet != nil && item.Snippet.PublishedAt != "" {
		if parsed, err := time.Parse(time.RFC3339, item.Snippet.PublishedAt); err == nil {
			ts = parsed.UTC()
		}
	}

	id := strings.TrimSpace(item.Id)
	if id == "" {
		id = "youtube-" + ts.Format(time.RFC3339Nano)
	}

	username := ""
	displayName := ""
	userID := ""
	avatarURL := ""

	if item.AuthorDetails != nil {
		userID = item.AuthorDetails.ChannelId
		displayName = strings.TrimSpace(item.AuthorDetails.DisplayName)
		avatarURL = strings.TrimSpace(item.AuthorDetails.ProfileImageUrl)
	}

	message := ""
	messageText := ""
	room := ""
	serviceMessage := false
	if item.Snippet != nil {
		room = item.Snippet.LiveChatId
		message = item.Snippet.DisplayMessage
		if item.Snippet.TextMessageDetails != nil {
			messageText = item.Snippet.TextMessageDetails.MessageText
		}
		if item.Snippet.Type != "" && item.Snippet.Type != "textMessageEvent" {
			serviceMessage = true
			if message == "" {
				message = item.Snippet.Type
			}
		}
	}
	if message == "" && messageText != "" {
		message = messageText
	}

	if displayName == "" {
		displayName = userID
	}
	username = displayName

	var badges []string
	if item.AuthorDetails != nil {
		if item.AuthorDetails.IsChatOwner {
			badges = append(badges, "owner")
		}
		if item.AuthorDetails.IsChatModerator {
			badges = append(badges, "moderator")
		}
		if item.AuthorDetails.IsVerified {
			badges = append(badges, "verified")
		}
		if item.AuthorDetails.IsChatSponsor {
			badges = append(badges, "member")
		}
	}

	return bus.ChatMessage{
		ID:             id,
		Platform:       platformYouTube,
		UserID:         userID,
		Username:       username,
		DisplayName:    displayName,
		Message:        message,
		Room:           room,
		ServiceMessage: serviceMessage,
		AvatarURL:      avatarURL,
		Badges:         badges,
		Timestamp:      ts,
	}
}

// messageTextFromLiveChat returns the raw YouTube message text with emoji shortcuts.
func messageTextFromLiveChat(item *youtube.LiveChatMessage) string {
	if item == nil || item.Snippet == nil || item.Snippet.TextMessageDetails == nil {
		return ""
	}
	return item.Snippet.TextMessageDetails.MessageText
}
