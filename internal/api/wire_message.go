package api

import (
	"encoding/json"
	"strings"
	"time"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/store"
)

const (
	wireMessageType         = "message"
	wireMessageDeletedType  = "message_deleted"
	wireOverlaySettingsType = "overlay_settings"
	wireAlertType           = "alert"
	wireCommandOutcomeType  = "command_outcome"
)

// wireChatMessage is the JSON payload sent to overlay WebSocket clients.
type wireChatMessage struct {
	IsAIMessage bool                  `json:"is_ai_message,omitempty"`
	Type        string                `json:"type"`
	ID          string                `json:"id,omitempty"`
	Platform    string                `json:"platform"`
	UserID      string                `json:"user_id,omitempty"`
	User        string                `json:"user"`
	Username    string                `json:"username,omitempty"`
	Message     string                `json:"message"`
	Fragments   []bus.MessageFragment `json:"fragments,omitempty"`
	DisplayName string                `json:"display_name,omitempty"`
	AvatarURL   string                `json:"avatar_url,omitempty"`
	Badges      []string              `json:"badges,omitempty"`
	Timestamp   string                `json:"timestamp,omitempty"`
	IsCommand   bool                  `json:"is_command,omitempty"`
}

type wireOverlaySettings struct {
	Type                       string               `json:"type"`
	Overlay                    config.OverlayConfig `json:"overlay"`
	HideCommandMessages        bool                 `json:"hide_command_messages"`
	HideCommandCooldownOverlay bool                 `json:"hide_command_cooldown_overlay"`
}

type wireCommandOutcome struct {
	Type                string `json:"type"`
	MessagePlatform     string `json:"message_platform"`
	MessageID           string `json:"message_id"`
	Trigger             string `json:"trigger"`
	Status              string `json:"status"`
	CooldownRemainingMs int    `json:"cooldown_remaining_ms"`
	Reason              string `json:"reason,omitempty"`
	ReasonLabel         string `json:"reason_label,omitempty"`
}

type wireMessageDeleted struct {
	Type     string `json:"type"`
	Platform string `json:"platform"`
	ID       string `json:"id"`
}

type wireAlert struct {
	Type              string `json:"type"`
	Name              string `json:"name"`
	AvatarURL         string `json:"avatar_url,omitempty"`
	Text              string `json:"text"`
	Points            int    `json:"points"`
	Sound             string `json:"sound,omitempty"`
	DurationMs        int    `json:"duration_ms"`
	Source            string `json:"source"`
	CreatedAt         string `json:"created_at"`
	ImageAsset        string `json:"image_asset,omitempty"`
	SoundFile         string `json:"sound_file,omitempty"`
	SoundVolume       int    `json:"sound_volume"`
	Layout            string `json:"layout,omitempty"`
	ImageFit          string `json:"image_fit,omitempty"`
	ImageSizePct      int    `json:"image_size_pct"`
	Trigger           string `json:"trigger,omitempty"`
	AwardID           string `json:"award_id,omitempty"`
	AwardName         string `json:"award_name,omitempty"`
	ContractID        string `json:"contract_id,omitempty"`
	ContractTitle     string `json:"contract_title,omitempty"`
	ContractObjective string `json:"contract_objective,omitempty"`
	GreetingKind      string `json:"greeting_kind,omitempty"`
	MessagePlatform   string `json:"message_platform,omitempty"`
	MessageID         string `json:"message_id,omitempty"`
	MessageText       string `json:"message_text,omitempty"`
}

func greetingAlertWirePayload(greeting store.Greeting, name, avatarURL, text string, createdAt time.Time) ([]byte, error) {
	alert := wireAlert{Type: wireAlertType, Name: name, AvatarURL: avatarURL, Text: text, DurationMs: greeting.DurationMs, Source: "greeting", GreetingKind: string(greeting.ID), CreatedAt: createdAt.UTC().Format(time.RFC3339Nano)}
	applyCatalogAlertMedia(&alert, greeting.ImageAsset, greeting.SoundFile, greeting.Sound, greeting.SoundVolume, greeting.Layout, greeting.ImageFit, greeting.ImageSizePct)
	data, err := json.Marshal(alert)
	if err != nil {
		return nil, errors.Errorf("marshal greeting alert wire event: %w", err)
	}
	return data, nil
}

func contractAlertWirePayload(contract *store.ViewerContract, createdAt time.Time) ([]byte, error) {
	alert := wireAlert{
		Type:              wireAlertType,
		Name:              contract.RewardName,
		Text:              contract.Title,
		Points:            contract.RewardPoints,
		DurationMs:        contract.RewardDurationMs,
		Source:            "contract",
		CreatedAt:         createdAt.UTC().Format(time.RFC3339Nano),
		AwardID:           contract.RewardID,
		AwardName:         contract.RewardName,
		ContractID:        contract.ID,
		ContractTitle:     contract.Title,
		ContractObjective: contract.Objective,
	}
	applyCatalogAlertMedia(
		&alert,
		contract.RewardImageAsset,
		contract.RewardSoundFile,
		contract.RewardSound,
		contract.RewardSoundVolume,
		contract.RewardLayout,
		contract.RewardImageFit,
		contract.RewardImageSizePct,
	)

	data, err := json.Marshal(alert)
	if err != nil {
		return nil, errors.Errorf("marshal contract alert wire event: %w", err)
	}
	return data, nil
}

func chatMessageWirePayload(msg bus.ChatMessage, isCommand bool) ([]byte, error) {
	user := msg.Username
	if msg.DisplayName != "" {
		user = msg.DisplayName
	}

	wire := wireChatMessage{
		Type:        wireMessageType,
		IsAIMessage: msg.IsAIMessage,
		ID:          msg.ID,
		Platform:    msg.Platform,
		UserID:      msg.UserID,
		User:        user,
		Username:    msg.Username,
		Message:     msg.Message,
		Fragments:   msg.Fragments,
		DisplayName: msg.DisplayName,
		AvatarURL:   msg.AvatarURL,
		Badges:      msg.Badges,
		IsCommand:   isCommand,
	}
	if !msg.Timestamp.IsZero() {
		wire.Timestamp = msg.Timestamp.UTC().Format(time.RFC3339)
	}

	data, err := json.Marshal(wire)
	if err != nil {
		return nil, errors.Errorf("marshal chat wire message: %w", err)
	}

	return data, nil
}

func commandOutcomeWirePayload(
	messagePlatform, messageID, trigger, status string,
	cooldownRemainingMs int,
	reason, reasonLabel string,
) ([]byte, error) {
	payload := wireCommandOutcome{
		Type:                wireCommandOutcomeType,
		MessagePlatform:     messagePlatform,
		MessageID:           messageID,
		Trigger:             trigger,
		Status:              status,
		CooldownRemainingMs: cooldownRemainingMs,
	}
	if strings.TrimSpace(reason) != "" {
		payload.Reason = reason
	}
	if strings.TrimSpace(reasonLabel) != "" {
		payload.ReasonLabel = reasonLabel
	}
	data, err := json.Marshal(payload)
	if err != nil {
		return nil, errors.Errorf("marshal command outcome wire event: %w", err)
	}
	return data, nil
}

func overlaySettingsWirePayload(cfg config.Config) ([]byte, error) {
	data, err := json.Marshal(wireOverlaySettings{
		Type:                       wireOverlaySettingsType,
		Overlay:                    cfg.Overlay,
		HideCommandMessages:        cfg.HideCommandMessages,
		HideCommandCooldownOverlay: cfg.HideCommandCooldownOverlay,
	})
	if err != nil {
		return nil, errors.Errorf("marshal overlay settings wire event: %w", err)
	}
	return data, nil
}

func messageDeletedWirePayload(platform, id string) ([]byte, error) {
	data, err := json.Marshal(wireMessageDeleted{
		Type:     wireMessageDeletedType,
		Platform: platform,
		ID:       id,
	})
	if err != nil {
		return nil, errors.Errorf("marshal message deleted wire event: %w", err)
	}

	return data, nil
}

func alertWirePayload(cmd *store.Command, msg bus.ChatMessage, text string, points int) ([]byte, error) {
	name := msg.Username
	if msg.DisplayName != "" {
		name = msg.DisplayName
	}

	alert := wireAlert{
		Type:       wireAlertType,
		Name:       name,
		AvatarURL:  msg.AvatarURL,
		Text:       text,
		Points:     points,
		DurationMs: cmd.DurationMs,
		Source:     "command",
		CreatedAt:  time.Now().UTC().Format(time.RFC3339Nano),
		Trigger:    cmd.Trigger,
	}
	applyCatalogAlertMedia(
		&alert, cmd.ImageAsset, cmd.SoundFile, cmd.Sound, cmd.SoundVolume, cmd.Layout, cmd.ImageFit, cmd.ImageSizePct,
	)

	data, err := json.Marshal(alert)
	if err != nil {
		return nil, errors.Errorf("marshal alert wire event: %w", err)
	}

	return data, nil
}

type awardAlertContext struct {
	Contract        *store.ViewerContract
	MessagePlatform string
	MessageID       string
	MessageText     string
}

func awardAlertWirePayload(
	award *store.AwardType,
	name, avatarURL, text string,
	points int,
	createdAt time.Time,
	context awardAlertContext,
) ([]byte, error) {
	alert := wireAlert{
		Type:            wireAlertType,
		Name:            name,
		AvatarURL:       avatarURL,
		Text:            text,
		Points:          points,
		DurationMs:      award.DurationMs,
		Source:          "award",
		CreatedAt:       createdAt.UTC().Format(time.RFC3339Nano),
		AwardID:         award.ID,
		AwardName:       award.Name,
		MessagePlatform: context.MessagePlatform,
		MessageID:       context.MessageID,
		MessageText:     context.MessageText,
	}
	if contract := context.Contract; contract != nil {
		alert.ContractID = contract.ID
		alert.ContractTitle = contract.Title
		alert.ContractObjective = contract.Objective
	}
	applyCatalogAlertMedia(
		&alert, award.ImageAsset, award.SoundFile, award.Sound, award.SoundVolume, award.Layout, award.ImageFit, award.ImageSizePct,
	)

	data, err := json.Marshal(alert)
	if err != nil {
		return nil, errors.Errorf("marshal award alert wire event: %w", err)
	}

	return data, nil
}

func applyCatalogAlertMedia(
	alert *wireAlert,
	imageAsset, soundFile, builtInSound string,
	soundVolume int,
	layout, imageFit string,
	imageSizePct int,
) {
	if imageAsset != "" {
		alert.ImageAsset = imageAsset
	}
	if soundFile != "" {
		alert.SoundFile = soundFile
	} else if builtInSound != "" {
		alert.Sound = builtInSound
	}
	alert.SoundVolume = store.NormalizeCatalogSoundVolume(soundVolume)
	alert.Layout = store.NormalizeCatalogLayout(layout)
	alert.ImageFit = store.NormalizeCatalogImageFit(imageFit)
	alert.ImageSizePct = store.NormalizeCatalogImageSizePct(imageSizePct)
}
