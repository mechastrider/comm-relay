# Config Store

## Purpose

Persists operator settings in the profile SQLite database, applies safe defaults, validates updates, and never exposes secrets through the admin API.

## Requirements

### Requirement: Persistent application command audio preference
The config SHALL expose `admin.command_sound_enabled` as a boolean. Fresh configurations and existing configurations omitting this field MUST resolve to true. Explicit false MUST survive save, reload, restart, and unrelated settings updates. Older clients omitting the field during config updates MUST preserve the stored preference.

#### Scenario: Upgrade without a preference
- **WHEN** an existing config omits `admin.command_sound_enabled`
- **THEN** app command audio is enabled

#### Scenario: Explicit disable persists
- **WHEN** the operator disables app command audio and restarts the application
- **THEN** the setting remains false

#### Scenario: Older settings client
- **WHEN** a config update omits `admin.command_sound_enabled`
- **THEN** the previously saved value is retained

### Requirement: Missing config file is created with defaults
On a fresh profile the system SHALL initialize settings in SQLite and start with those defaults. Defaults SHALL include `server_port` 17877, all platforms disabled, overlay `max_messages` 30, `message_ttl_seconds` 20, font size 18 px, theme `default`, native and third-party emotes enabled, image previews disabled, `day_reset_hour` 6, `activity_interval_seconds` 300, `activity_session_limit` 10, and `activity_xp` 1. New files MUST NOT use `points_per_message` as a progress rule.

#### Scenario: First launch
- **WHEN** CommRelay starts with an empty profile
- **THEN** the database is created with operator defaults including activity interval 300, session limit 10, activity XP 1, `day_reset_hour` 6 and the process continues

### Requirement: Older files receive additive defaults
On load, omitted newer fields SHALL be filled with current defaults without discarding operator values that are already present.

#### Scenario: Legacy overlay without presets
- **WHEN** a config file has overlay theme, TTL, and limit fields but no `overlay.presets`
- **THEN** the store creates a Default preset from those fields and continues

#### Scenario: Legacy overlay without emotes block
- **WHEN** a config file omits `overlay.emotes`
- **THEN** Twitch, YouTube, VK, FFZ, BTTV, and 7TV emotes default to enabled

#### Scenario: Legacy file without stats fields
- **WHEN** a config file omits `day_reset_hour` and all activity fields
- **THEN** `day_reset_hour` defaults to 6 and activity defaults to interval 300, session limit 10, and XP 1 without discarding other operator values

#### Scenario: Legacy points per message
- **WHEN** a config file contains `points_per_message` 1
- **THEN** ingest does not add 1 XP per message and activity defaults apply unless activity fields are already present

### Requirement: Buff cap fields have additive defaults
On load, omitted `buffs_per_award_per_viewer` SHALL default to 1 and omitted `buff_max_unique_viewers` SHALL default to 5 without discarding other operator values. Both MUST be integers ≥ 0. Public config JSON SHALL include them. Both values SHALL survive import into SQLite.

#### Scenario: Legacy config without buff caps
- **WHEN** a config file omits both buff cap fields
- **THEN** the store uses per-viewer cap 1 and unique-viewer cap 5 and continues

#### Scenario: Zero unique cap is stored
- **WHEN** the operator saves `buff_max_unique_viewers` 0
- **THEN** the value persists and successful buffing is disabled per `viewer-social-commands`

### Requirement: Invalid settings are rejected with field errors
The system SHALL reject invalid settings before persisting them.

#### Scenario: Settings validation
- **WHEN** a submitted configuration fails validation
- **THEN** Validation SHALL cover port range 1–65535, overlay message count ≥ 1, TTL ≥ 0, font size 12–48 px, known display modes and themes, required channel values when a platform is enabled, YouTube connection/chat modes, image-preview bounds, `day_reset_hour` as an integer 0–23, and `activity_interval_seconds`, `activity_session_limit`, and `activity_xp` as integers ≥ 0.
- **AND** Validation SHALL additionally cover `buffs_per_award_per_viewer` and `buff_max_unique_viewers` as integers ≥ 0.
- **AND** Presence of `overlay.page_opacity` SHALL be rejected so the overlay page stays transparent for OBS.

#### Scenario: Enabled Twitch without channel
- **WHEN** an update enables Twitch with an empty channel
- **THEN** the save is rejected and the `twitch_channel` field error is returned

#### Scenario: Page opacity is set
- **WHEN** an update includes `overlay.page_opacity`
- **THEN** the save is rejected with field `overlay_page_opacity`

#### Scenario: Activity interval negative
- **WHEN** an update sets `activity_interval_seconds` to -1
- **THEN** the save is rejected and the `activity_interval_seconds` field error is returned

#### Scenario: Day reset hour out of range
- **WHEN** an update sets `day_reset_hour` to 24
- **THEN** the save is rejected and the `day_reset_hour` field error is returned

#### Scenario: Negative unique cap
- **WHEN** an update sets `buff_max_unique_viewers` to -1
- **THEN** the save is rejected and the `buff_max_unique_viewers` field error is returned

### Requirement: Public config exposes activity settings
`GET /api/config` and successful config updates SHALL include `activity_interval_seconds`, `activity_session_limit`, and `activity_xp`. They MUST NOT present `points_per_message` as an operator-controlled progress setting.

#### Scenario: Read activity settings
- **WHEN** the admin requests `GET /api/config` after a first-run default file
- **THEN** the public JSON includes activity interval 300, session limit 10, and activity XP 1

### Requirement: Admin reads omit secrets
`GET /api/config` and successful config updates SHALL return a public view. OAuth access/refresh tokens, the Google client secret, and the SOCKS5 password MUST NOT appear in that JSON. The public view MAY report `has_client_secret`, `connected`, and `has_password` booleans.

#### Scenario: Config contains OAuth tokens
- **WHEN** the admin requests `GET /api/config`
- **THEN** the JSON has no `access_token`, `refresh_token`, `client_secret`, or SOCKS password values

### Requirement: Blank secret fields do not wipe stored secrets
When an update omits YouTube OAuth tokens/secret or the SOCKS5 password, the store SHALL keep the previously saved secret values.

#### Scenario: Overlay-only save
- **WHEN** the admin saves overlay settings without resending the YouTube refresh token
- **THEN** the stored refresh token remains unchanged

### Requirement: Active preset changes preserve unrelated configuration
The config store SHALL validate and persist a requested `overlay.active_preset_id` as one atomic mutation of the current stored configuration. The mutation MUST preserve every unrelated setting and secret and MUST NOT require the caller to resubmit a full config document.

#### Scenario: Activate existing preset
- **WHEN** the stored config contains preset `stream-main` and activation requests `stream-main`
- **THEN** only `overlay.active_preset_id` changes and the updated config is persisted through the existing atomic write path

#### Scenario: Concurrent cold settings already persisted
- **WHEN** platform or interface settings were saved before an active-preset request is handled
- **THEN** those latest stored values remain unchanged after activation

#### Scenario: Unknown preset
- **WHEN** activation requests an identifier not present in `overlay.presets`
- **THEN** the mutation is rejected and the stored config remains unchanged

### Requirement: Overlay presets may store per-surface overrides
Each overlay preset MAY include a `surfaces` object. The application SHALL resolve per-surface overrides without rewriting stored presets on load.

#### Scenario: Leaderboard fields
- **WHEN** a preset supplies leaderboard settings
- **THEN** `surfaces.leaderboard.sizing_mode` SHALL be `auto` or `fixed` when present.
- **AND** `surfaces.leaderboard.font_size_px` SHALL be an integer 12–48 when present.
- **AND** `surfaces.leaderboard.layout` SHALL be `panel` or `chips` when present.
- **AND** `surfaces.leaderboard.title_mode` SHALL be `theme`, `custom`, or `hidden` when present.
- **AND** `surfaces.leaderboard.title` SHALL be a string of at most 64 Unicode code points when present and SHALL be non-blank when `title_mode` is `custom`.
- **AND** `surfaces.leaderboard.show_message_count` SHALL be boolean when present and omitted SHALL default to false.
- **AND** `surfaces.leaderboard.max_entries` SHALL be an integer 1–20 when present; omitted SHALL default to 5.

#### Scenario: Alert fields
- **WHEN** a preset supplies alert settings
- **THEN** `surfaces.alerts.sizing_mode` SHALL be `auto` or `fixed` when present.
- **AND** `surfaces.alerts.font_size_px` SHALL be an integer 12–48 when present, and `surfaces.alerts.image_size_pct` SHALL be an integer 25–300 when present.
- **AND** Omitted alerts font SHALL inherit the preset `font_size_px`; omitted alerts image size SHALL default to 100.

#### Scenario: Surface opacity and scope
- **WHEN** the application resolves surface styles
- **THEN** `surfaces.chat.panel_opacity`, `surfaces.leaderboard.panel_opacity`, and `surfaces.alerts.panel_opacity` SHALL each be a number from 0 through 1 when present.
- **AND** Omitted surface opacity SHALL normally inherit shared `style.panel_opacity`.
- **AND** For a legacy `cockpit_panel`, `cockpit_popups`, or `g_rebels_popups` preset whose shared opacity is zero, omission SHALL preserve that theme's historical glass alpha; any explicit surface opacity, including zero, SHALL win.
- **AND** Unknown surface keys MAY be ignored.
- **AND** Chat fields on the preset SHALL remain the chat defaults.
- **AND** Page opacity MUST remain unsupported.

#### Scenario: Legacy sizing and titles
- **WHEN** the application loads a preset with omitted modes
- **THEN** Omitted leaderboard sizing SHALL resolve to `fixed` when a legacy leaderboard-specific `font_size_px` exists and to `auto` otherwise.
- **AND** Omitted alerts sizing SHALL resolve to `fixed` when a legacy alerts-specific `font_size_px` exists and to `auto` otherwise.
- **AND** A valid `font_size_px` query override SHALL always select fixed behavior.
- **AND** Omitted title mode SHALL resolve to `custom` when a non-blank legacy title exists and to `theme` otherwise.
- **AND** Theme mode MAY have no visible default title for a minimal theme.
- **AND** These resolutions MUST NOT rewrite stored presets merely because they were loaded or published unchanged.

#### Scenario: New default presentation
- **WHEN** a preset omits sizing mode, leaderboard font override, title mode, title, message-count visibility, and max entries
- **THEN** the leaderboard uses responsive sizing, the theme title, hides message count, and caps display at five rows

#### Scenario: Inherit font
- **WHEN** a saved preset has shared `font_size_px` 18 and no leaderboard font or sizing mode
- **THEN** automatic sizing uses 18 px as its fallback/reference base without creating an override

#### Scenario: Stored leaderboard font
- **WHEN** a preset stores leaderboard `font_size_px` 14 and no sizing mode
- **THEN** chat keeps the shared font and the leaderboard resolves fixed 14 px behavior

#### Scenario: Legacy custom font
- **WHEN** a stored preset has leaderboard `font_size_px` 14 and no sizing mode
- **THEN** it retains fixed 14 px behavior until the operator selects automatic sizing

#### Scenario: Legacy custom title
- **WHEN** a stored preset has non-blank title `Топ эфира` and no title mode
- **THEN** it resolves as a custom title in the selected theme's title slot

#### Scenario: Invalid custom title
- **WHEN** an update sets title mode to `custom` with a blank or overlong title
- **THEN** the save is rejected with a field error on the leaderboard title

#### Scenario: Invalid sizing or title mode
- **WHEN** an update sends an unknown leaderboard sizing mode or title mode
- **THEN** the save is rejected with a field error and the stored preset remains unchanged

#### Scenario: Invalid layout rejected
- **WHEN** an update sets `surfaces.leaderboard.layout` to a value other than `panel` or `chips`
- **THEN** the save is rejected with a field error on that layout field

#### Scenario: Invalid leaderboard font rejected
- **WHEN** an update sets `surfaces.leaderboard.font_size_px` to 8
- **THEN** the save is rejected with a field error on that font field

#### Scenario: Alert overrides remain valid
- **WHEN** a preset stores alerts font 24 and image size 150
- **THEN** chat keeps the shared font and `/overlay/alert` uses those valid overrides

#### Scenario: Stored alerts font
- **WHEN** a preset stores `surfaces.alerts.font_size_px` 24
- **THEN** chat keeps the shared font and `/overlay/alert` uses 24 px

#### Scenario: Invalid alerts font rejected
- **WHEN** an update sets `surfaces.alerts.font_size_px` to 8
- **THEN** the save is rejected with a field error on that font field

#### Scenario: Invalid alerts image size rejected
- **WHEN** an update sets `surfaces.alerts.image_size_pct` to 400
- **THEN** the save is rejected with a field error on that image-size field

#### Scenario: Invalid alert override rejected
- **WHEN** an update sets alerts font to 8 or image size to 400
- **THEN** the save is rejected with a field error on the invalid alert field

#### Scenario: Legacy preset inherits shared opacity
- **WHEN** a stored preset has shared panel opacity `0.58` and no surface opacity fields
- **THEN** Chat, Leaderboard, and Alerts each resolve panel opacity `0.58`

#### Scenario: Three independent opacity values
- **WHEN** a preset stores chat `0.20`, leaderboard `0.65`, and alerts `0.40`
- **THEN** public config preserves all three values independently

#### Scenario: Three independent values
- **WHEN** a preset stores chat opacity `0.20`, leaderboard opacity `0.65`, and alerts opacity `0.40`
- **THEN** public config preserves all three values independently

#### Scenario: Invalid surface opacity
- **WHEN** an update sets alerts panel opacity to `1.2`
- **THEN** the save is rejected with a field error and the stored preset is unchanged

#### Scenario: First publish from a legacy preset
- **WHEN** Studio opens a legacy preset and the operator publishes without changing opacity
- **THEN** every surface retains its effective appearance and no opacity override is materialized merely by publishing

#### Scenario: Legacy cockpit glass remains readable
- **WHEN** a cockpit preset has shared opacity `0` and no per-surface opacity fields
- **THEN** every surface retains that theme's historical glass alpha without rewriting the preset

#### Scenario: Explicit transparent cockpit surface
- **WHEN** the operator explicitly stores chat opacity `0` in that cockpit preset
- **THEN** chat chrome becomes transparent while omitted leaderboard and alerts surfaces retain historical glass alpha

#### Scenario: Invalid rank cap rejected
- **WHEN** an update sets `surfaces.leaderboard.max_entries` to 0
- **THEN** the save is rejected with a field error on that field

#### Scenario: Default rank cap
- **WHEN** a preset omits `surfaces.leaderboard.max_entries`
- **THEN** leaderboard data and rendering are capped at five rows

#### Scenario: Stored title
- **WHEN** a preset stores title `Топ эфира` and resolves custom mode
- **THEN** public config preserves that string and the leaderboard uses it in the themed title slot

#### Scenario: Overlong title rejected
- **WHEN** an update sets `surfaces.leaderboard.title` longer than 64 code points
- **THEN** the save is rejected with a field error on that field

### Requirement: hide_command_messages is a persisted operator flag
SQLite SHALL store `hide_command_messages` as a boolean, default false. Omitted keys on load SHALL default to false. Public `GET /api/config` SHALL include the flag. Invalid non-boolean values SHALL be rejected with a field error.

#### Scenario: First launch
- **WHEN** a new config file is created
- **THEN** `hide_command_messages` is false

#### Scenario: Legacy file
- **WHEN** an existing config omits `hide_command_messages`
- **THEN** the store treats it as false without dropping other settings

### Requirement: hide_command_cooldown_overlay is a persisted operator flag
SQLite SHALL store `hide_command_cooldown_overlay` as a boolean, default false. Omitted keys on load SHALL default to false (overlay shows a short cooldown row). Public `GET /api/config` SHALL include the flag. Invalid non-boolean values SHALL be rejected with a field error. The field is installation-global; overlay presets MUST NOT override it.

#### Scenario: First launch
- **WHEN** a new config file is created
- **THEN** `hide_command_cooldown_overlay` is false

#### Scenario: Legacy file
- **WHEN** an existing config omits `hide_command_cooldown_overlay`
- **THEN** the store treats it as false without dropping other settings

#### Scenario: Save hide overlay cooldown
- **WHEN** the operator saves `hide_command_cooldown_overlay` true
- **THEN** public config returns true and overlay clients receive the updated flag

### Requirement: streamer_display_name is a persisted operator string
SQLite SHALL store `streamer_display_name` as a string, default empty. The value SHALL be trimmed. Length MUST be at most 64 Unicode code points. Omitted keys on load SHALL default to empty. Public `GET /api/config` SHALL include the field. Invalid non-string or overlong values SHALL be rejected with a field error. The field is installation-global; overlay presets MUST NOT override it.

#### Scenario: First launch
- **WHEN** CommRelay starts with an empty profile
- **THEN** public config includes `streamer_display_name` as an empty string

#### Scenario: Save name
- **WHEN** the operator saves `streamer_display_name` `Jake`
- **THEN** `POST /api/config/update` persists `Jake` and later template resolution uses `Jake`

#### Scenario: Too long
- **WHEN** an update sets `streamer_display_name` longer than 64 Unicode code points
- **THEN** the save is rejected with a field error on `streamer_display_name`

### Requirement: custom_avatars_enabled is a persisted operator flag
SQLite SHALL store `custom_avatars_enabled` as a boolean, default true. Omitted keys on load SHALL default to true. Public `GET /api/config` SHALL include the flag. Invalid non-boolean values SHALL be rejected with a field error. The field is installation-global; overlay presets MUST NOT override it.

#### Scenario: First launch
- **WHEN** a new config file is created
- **THEN** `custom_avatars_enabled` is true

#### Scenario: Legacy file
- **WHEN** an existing config omits `custom_avatars_enabled`
- **THEN** the store treats it as true without dropping other settings

#### Scenario: Disable custom portraits
- **WHEN** the operator saves `custom_avatars_enabled` false
- **THEN** resolved portraits ignore stored custom files until the flag is enabled again

### Requirement: Config persists leaderboard visibility policy
The profile and public config SHALL expose `leaderboard_visibility` with `policy`, `display_seconds`, `cooldown_seconds`, `dirty_interval_seconds`, `show_on_award`, and `show_on_rank_change`. Policy SHALL be `always`, `automatic`, or `on_request`; numeric bounds SHALL follow the leaderboard-visibility capability; trigger fields SHALL be boolean.

#### Scenario: Leaderboard policy values
- **WHEN** the application loads visibility settings
- **THEN** New configuration files SHALL default to automatic policy, 15-second display, 300-second cooldown, 900-second dirty interval, and both automatic triggers enabled.
- **AND** Loading an older file with no `leaderboard_visibility` object SHALL use `always` to preserve its shipped behavior.

#### Scenario: New installation defaults
- **WHEN** CommRelay creates a new config file
- **THEN** public config contains the automatic policy and the documented timing and trigger defaults

#### Scenario: Existing installation upgrade
- **WHEN** CommRelay loads a pre-change config without `leaderboard_visibility`
- **THEN** the leaderboard remains always visible until the operator chooses another policy

#### Scenario: Invalid policy
- **WHEN** a config update sends `leaderboard_visibility.policy` `sometimes`
- **THEN** the save is rejected with a field error and the previous policy remains active

#### Scenario: Secrets remain omitted
- **WHEN** a client reads `GET /api/config`
- **THEN** the visibility object is returned without changing existing secret-redaction behavior

### Requirement: Overlay presets may store viewer-title visibility
`surfaces.leaderboard.show_viewer_titles` SHALL be an optional boolean in stored and public overlay presets. Omission MUST resolve to false and MUST NOT rewrite an unchanged legacy preset. Invalid non-boolean values SHALL reject config update with a field error while preserving stored configuration.

#### Scenario: Legacy config load
- **WHEN** an older preset has no `show_viewer_titles` field
- **THEN** public config resolves it as false and the file is not rewritten solely for that default

#### Scenario: Publish enabled titles
- **WHEN** Studio publishes `show_viewer_titles` true
- **THEN** the preset persists true while unrelated configuration and secrets remain unchanged

### Requirement: Overlay presets may configure recap backdrop opacity
Each overlay preset MAY include `surfaces.recap.panel_opacity` as a number from 0 through 1. When omitted, each theme SHALL resolve a readable full-canvas recap default without materializing the field during load or an unchanged publish. An explicit value, including zero, SHALL win. Unknown recap surface keys MAY be ignored, and page opacity MUST remain unsupported.

#### Scenario: Legacy preset
- **WHEN** an existing preset has no `surfaces.recap`
- **THEN** `/overlay/recap` uses the theme's recap default and the config is not rewritten

#### Scenario: Explicit transparent backdrop
- **WHEN** the operator publishes recap panel opacity `0`
- **THEN** recap panel chrome becomes transparent while its text and decorative content remain rendered

#### Scenario: Invalid recap opacity
- **WHEN** an update sets recap panel opacity to `1.2`
- **THEN** the update is rejected with a field error and the stored preset is unchanged

### Requirement: AI configuration and persistent pause
Config SHALL keep AI provider profiles, limits and character bindings in ai_messages. The persisted paused flag defaults false. Legacy experimental flags are ignored on read and omitted on write. Incomplete setup SHALL be saveable, and admission requires configured providers, credentials and eligible media. Credentials SHALL resolve through the profile credential backend. Changed configuration invalidates stale work.

#### Scenario: Upgrade existing installation
- **WHEN** config has no features section
- **THEN** the built-in command is listed and no provider is contacted during startup

#### Scenario: Missing secret
- **WHEN** the selected credential source is missing
- **THEN** the provider is shown as unconfigured and admission is unavailable

#### Scenario: Disable and enable later
- **WHEN** an operator disables the configured feature and later enables it again
- **THEN** settings remain available but old pending jobs do not resume

#### Scenario: Save rejected by validation
- **WHEN** an operator saves settings that fail validation
- **THEN** the admin keeps the draft, shows the error next to the save action and moves focus to the first invalid field or its message

#### Scenario: Understand AI errors in the selected language
- **WHEN** AI validation, a provider request or a job reports an error
- **THEN** the admin renders known errors in the selected RU/EN interface language with red error styling, separate from neutral hints and timestamps
- **AND** an empty character catalog explicitly instructs the operator to configure an eligible character for speech
- **AND** unknown errors retain their diagnostic detail with a localized error label

#### Scenario: Consistent experimental settings appearance
- **WHEN** an operator opens experimental AI settings
- **THEN** panels, headings, fields, checkboxes and tabs use the shared settings visual language and theme tokens
- **AND** tabs support arrow-key navigation and expose their selected panel
- **AND** populated character forms remain scrollable without horizontal overflow at desktop and narrow widths

### Requirement: Persistent character artwork and command bindings
Each character SHALL have a stable ID, voice, role and ordered image variations. The first image is the default. A character command SHALL bind a unique trigger to a character ID. Legacy command image bindings with resolvable media SHALL retain their artwork, fit, sizing, volume and layout on upgrade.

#### Scenario: Renaming a character
- **WHEN** the operator changes the display name of a character with a configured command
- **THEN** the binding continues to address the same character ID
