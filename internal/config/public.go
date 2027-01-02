package config

// PublicConfig is returned by the admin API without secrets or OAuth tokens.
type PublicConfig struct {
	Features                   Features                    `json:"features"`
	AIMessages                 AIMessages                  `json:"ai_messages"`
	ServerPort                 int                         `json:"server_port"`
	ActivityIntervalSeconds    int                         `json:"activity_interval_seconds"`
	ActivitySessionLimit       int                         `json:"activity_session_limit"`
	ActivityXP                 int                         `json:"activity_xp"`
	AutoStartStream            bool                        `json:"auto_start_stream"`
	DayResetHour               int                         `json:"day_reset_hour"`
	HideCommandMessages        bool                        `json:"hide_command_messages"`
	HideCommandCooldownOverlay bool                        `json:"hide_command_cooldown_overlay"`
	BuffsPerAwardPerViewer     int                         `json:"buffs_per_award_per_viewer"`
	BuffMaxUniqueViewers       int                         `json:"buff_max_unique_viewers"`
	CustomAvatarsEnabled       bool                        `json:"custom_avatars_enabled"`
	StreamerDisplayName        string                      `json:"streamer_display_name"`
	LeaderboardVisibility      LeaderboardVisibilityConfig `json:"leaderboard_visibility"`
	Network                    NetworkConfigPublic         `json:"network"`
	Twitch                     TwitchConfig                `json:"twitch"`
	YouTube                    YouTubeConfigPublic         `json:"youtube"`
	GoodGame                   GoodGameConfig              `json:"goodgame"`
	VK                         VKConfigPublic              `json:"vk"`
	Overlay                    OverlayConfig               `json:"overlay"`
	Admin                      AdminConfig                 `json:"admin"`
	Logging                    LoggingConfig               `json:"logging"`
}

// Public returns admin-safe settings (tokens and client secret omitted).
func (c Config) Public() PublicConfig {
	c.AIMessages.Episodes = nil
	return PublicConfig{
		Features: c.Features, AIMessages: c.AIMessages,
		ServerPort:                 c.ServerPort,
		ActivityIntervalSeconds:    c.ActivityIntervalSeconds,
		ActivitySessionLimit:       c.ActivitySessionLimit,
		ActivityXP:                 c.ActivityXP,
		AutoStartStream:            c.AutoStartStream,
		DayResetHour:               c.DayResetHour,
		HideCommandMessages:        c.HideCommandMessages,
		HideCommandCooldownOverlay: c.HideCommandCooldownOverlay,
		BuffsPerAwardPerViewer:     c.BuffsPerAwardPerViewer,
		BuffMaxUniqueViewers:       c.BuffMaxUniqueViewers,
		CustomAvatarsEnabled:       c.CustomAvatarsEnabled,
		StreamerDisplayName:        c.StreamerDisplayName,
		LeaderboardVisibility:      c.LeaderboardVisibility,
		Network:                    c.Network.public(),
		Twitch:                     c.Twitch,
		YouTube:                    c.YouTube.public(),
		GoodGame:                   c.GoodGame,
		VK:                         c.VK.public(),
		Overlay:                    c.Overlay,
		Admin:                      c.Admin,
		Logging:                    c.Logging,
	}
}

// ActivitySettings returns store-facing activity grant settings.
func (c Config) ActivitySettings() (intervalSeconds, sessionLimit, xp int) {
	return c.ActivityIntervalSeconds, c.ActivitySessionLimit, c.ActivityXP
}
