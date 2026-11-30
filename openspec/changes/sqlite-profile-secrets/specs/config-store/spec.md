## MODIFIED Requirements

### Requirement: Missing config file is created with defaults
On a fresh profile the system SHALL initialize settings in SQLite and start with those defaults. Defaults SHALL include `server_port` 17877, all platforms disabled, overlay `max_messages` 30, `message_ttl_seconds` 20, font size 18 px, theme `default`, native and third-party emotes enabled, image previews disabled, `day_reset_hour` 6, `activity_interval_seconds` 300, `activity_session_limit` 10, and `activity_xp` 1. New files MUST NOT use `points_per_message` as a progress rule.

#### Scenario: First launch
- **WHEN** CommRelay starts with an empty profile
- **THEN** the database is created with operator defaults including activity interval 300, session limit 10, activity XP 1, `day_reset_hour` 6 and the process continues

### Requirement: Buff cap fields have additive defaults
On load, omitted `buffs_per_award_per_viewer` SHALL default to 1 and omitted `buff_max_unique_viewers` SHALL default to 5 without discarding other operator values. Both MUST be integers ≥ 0. Public config JSON SHALL include them. Both values SHALL survive import into SQLite.

#### Scenario: Legacy config without buff caps
- **WHEN** a config file omits both buff cap fields
- **THEN** the store uses per-viewer cap 1 and unique-viewer cap 5 and continues

#### Scenario: Zero unique cap is stored
- **WHEN** the operator saves `buff_max_unique_viewers` 0
- **THEN** the value persists and successful buffing is disabled per `viewer-social-commands`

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
The profile and public config SHALL expose `leaderboard_visibility` with `policy`, `display_seconds`, `cooldown_seconds`, `dirty_interval_seconds`, `show_on_award`, and `show_on_rank_change`. Policy SHALL be `always`, `automatic`, or `on_request`; numeric bounds SHALL follow the leaderboard-visibility capability; trigger fields SHALL be boolean. New configuration files SHALL default to automatic policy, 15-second display, 300-second cooldown, 900-second dirty interval, and both automatic triggers enabled. Loading an older file with no `leaderboard_visibility` object SHALL use `always` to preserve its shipped behavior.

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
