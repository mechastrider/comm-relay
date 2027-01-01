# OBS Overlay

## Purpose

Renders aggregated chat in an OBS Browser Source rectangle: transparent page, capped queue, optional TTL, named presets, and safe fragment rendering.

## Requirements

### Requirement: Overlay page background stays transparent
The overlay document SHALL use a transparent page background so OBS Browser Source does not show a solid rectangle behind chat. The system MUST reject config that tries to set page opacity.

#### Scenario: Default overlay CSS
- **WHEN** OBS loads `/overlay`
- **THEN** `html` and `body` backgrounds are transparent

### Requirement: Visible queue is capped and may expire
The overlay SHALL keep at most `max_messages` rows (default 30). When `message_ttl_seconds` is greater than zero, rows SHALL leave after that TTL (default 20 seconds). TTL `0` SHALL keep messages until they fall off the cap.

#### Scenario: Cap exceeded
- **WHEN** more than `max_messages` live rows are shown
- **THEN** the oldest row is removed so the visible count stays at the cap

#### Scenario: TTL elapsed
- **WHEN** a row has been visible longer than `message_ttl_seconds` and TTL is not zero
- **THEN** that row is removed with the leave animation

### Requirement: Appearance follows the active preset and optional URL overrides
Overlay look SHALL come from `overlay.presets` and `active_preset_id` (theme, display mode, font size, style tokens, panel image). When `preset` is absent, `/overlay` and `/leaderboard` MUST follow the current `active_preset_id`, including changes delivered through `overlay_settings`.

#### Scenario: Appearance resolution
- **WHEN** the chat overlay resolves its appearance
- **THEN** When a valid `preset` is present, that source MUST remain pinned to the named preset.
- **AND** Query parameters `max_messages`, `message_ttl_seconds`, `font_size_px`, `display_mode`, and `theme` SHALL override matching values when valid so one process can feed multiple OBS scenes.

#### Scenario: Unpinned source follows activation
- **WHEN** an overlay or leaderboard URL has no `preset` query and the active preset changes
- **THEN** the source applies the newly active preset without requiring its OBS URL to be replaced

#### Scenario: Pinned preset query
- **WHEN** OBS loads `/overlay?preset=<id>` for an existing preset and another preset becomes active
- **THEN** the source continues using the preset named in its URL

#### Scenario: Invalid preset query
- **WHEN** the URL names a preset that does not exist
- **THEN** the source falls back to the active preset without failing to render

#### Scenario: Invalid theme query
- **WHEN** the URL has `theme=not-a-theme`
- **THEN** the overlay keeps the configured theme

### Requirement: Supported themes are explicit
The overlay SHALL support themes `default`, `dashboard`, `cockpit_panel`, `cockpit_popups`, `polar_night`, and `g_rebels_popups`, and display modes `normal` and `compact`.

#### Scenario: Cockpit popups
- **WHEN** theme is `cockpit_popups`
- **THEN** messages render as separate HUD popups rather than a single shared panel

#### Scenario: Seasonal MW5 popup preset
- **WHEN** the operator selects `polar_night` in Studio
- **THEN** chat, leaderboard panels and chips, alerts and recap show blue, frosted MW5 chrome
- **AND** seasonal entry effects on chat and alerts finish once, respect reduced motion and leave empty sources clear
- **AND** visible rank badges use seasonal artwork for the existing emblem ID and retain their accessible title
- **AND** switching themes restores the selected theme's artwork without modifying levels, awards, viewer data or content packs

### Requirement: Fragments render without HTML injection
Text fragments SHALL become text nodes. Emote and image-link fragments SHALL become constrained `<img>` elements with safe URLs. Unsupported or unsafe fragments SHALL fall back to text. The overlay MUST NOT assign untrusted strings to `innerHTML`.

#### Scenario: Emote fragment
- **WHEN** a message includes an `emote` fragment with an https URL
- **THEN** the overlay shows an inline image and the neighboring text as text nodes

#### Scenario: Unsafe URL
- **WHEN** a fragment URL is not `http` or `https`
- **THEN** the overlay does not create an image from that URL

### Requirement: Overlay restores recent history after reload
After the overlay loads, it SHALL fetch recent messages from `GET /api/messages/recent` and then follow `/ws`. History restore failure MUST NOT prevent live WebSocket updates.

#### Scenario: Browser Source refresh
- **WHEN** OBS reloads the overlay while history contains messages
- **THEN** those recent messages appear before new live lines

### Requirement: Overlay reconnects with backoff
If the WebSocket drops, the overlay SHALL reconnect with exponential backoff starting at 1s and capped at 30s.

#### Scenario: Server restarts
- **WHEN** `/ws` closes
- **THEN** the overlay attempts to reconnect without operator action

### Requirement: Overlay refills recent history after WebSocket reconnect
After an initial history restore on page load, each successful WebSocket reconnect SHALL fetch recent messages from `GET /api/messages/recent` (up to the current `max_messages` cap) before applying new live frames. History refill failure MUST NOT prevent live WebSocket updates.

#### Scenario: Brief disconnect during stream
- **WHEN** the overlay WebSocket reconnects after a drop while chat history still contains recent messages
- **THEN** messages missed during the disconnect are restored from recent history when available

### Requirement: Platform icon sits with the display name
When the platform marker is `icon` or `both`, the overlay SHALL render the platform icon immediately before the display name inside the message identity, in every supported theme. The icon MUST NOT occupy a leftover grid cell (for example under the avatar) in HUD themes.

#### Scenario: HUD popup with icon marker
- **WHEN** the theme is `cockpit_popups` or `g_rebels_popups` and the platform marker is `icon` or `both`
- **THEN** the platform icon appears on the same row as the display name, immediately before it

#### Scenario: Stripe hides the icon
- **WHEN** the platform marker is `stripe` or `none`
- **THEN** the platform icon is not shown

### Requirement: G-Rebels default platform marker includes the icon
New presets and theme-default style for `g_rebels_popups` SHALL use platform marker `both`. Existing presets that already stored a marker MUST keep that stored value.

#### Scenario: New G-Rebels preset
- **WHEN** the operator creates a preset with theme `g_rebels_popups` without overriding the platform marker
- **THEN** the marker is `both`

### Requirement: Preview backgrounds are a shared contrast set
When `/overlay` is loaded with a preview query, `preview_background` SHALL apply the same page backdrop for every theme: `white`, `checker`, `scene`, or `dark`. Legacy value `busy` SHALL be treated as `scene`. Missing or invalid values SHALL use `scene`. Outside preview, `html` and `body` backgrounds MUST remain transparent. Theme chrome MAY still cover parts of the backdrop.

#### Scenario: White preview backdrop
- **WHEN** the overlay URL includes a preview flag and `preview_background=white`
- **THEN** the page backdrop is solid white behind transparent overlay regions

#### Scenario: Legacy busy query
- **WHEN** the overlay URL includes a preview flag and `preview_background=busy`
- **THEN** the page backdrop is the same game-footage pattern as `scene`

#### Scenario: HUD theme preview fills the rectangle
- **WHEN** the theme is `cockpit_popups` or `g_rebels_popups` and preview uses `preview_background=scene`
- **THEN** the game-footage backdrop fills the Browser Source rectangle behind transparent HUD regions rather than the browser default white page

#### Scenario: Live OBS overlay
- **WHEN** `/overlay` loads without a preview query
- **THEN** the page background stays transparent

### Requirement: Admin source copy distinguishes following and pinned URLs
Studio SHALL offer an unpinned URL that follows the active preset as the primary copy action for the selected on-stream surface (chat overlay, leaderboard, or alerts). It SHALL also offer an explicitly labeled pinned URL for operators who require a scene-specific preset, from preview overflow and/or Add to OBS. Existing URLs with `preset` MUST remain valid. Leaderboard period continues to appear on leaderboard URLs as today.

#### Scenario: Copy default overlay source
- **WHEN** the operator uses the primary copy action while chat is the selected surface
- **THEN** the copied URL omits `preset` and is labeled as following the active preset

#### Scenario: Copy pinned leaderboard source
- **WHEN** the operator chooses the pinned copy option for a leaderboard look
- **THEN** the copied URL includes that preset's identifier and is labeled as pinned

#### Scenario: Copy default alert source
- **WHEN** the operator uses the primary copy action while alerts is the selected surface
- **THEN** the copied URL omits `preset` and uses the `/overlay/alert` path for the current listen address

### Requirement: Overlay themes are the on-stream visual language
Registered overlay themes (`default`, `dashboard`, `cockpit_panel`, `cockpit_popups`, `polar_night`, `g_rebels_popups`) SHALL define the visual language for every on-stream Browser Source that honors `preset`, not only the chat queue. Chat `/overlay` SHALL keep its existing per-theme message layout (panel versus popups). Other surfaces MUST use the same theme tokens and chrome language and MUST NOT ship an unthemed one-off look.

#### Scenario: Chat theme still selects message layout
- **WHEN** `/overlay?preset=<id>` loads a preset whose theme is `cockpit_popups`
- **THEN** chat messages still render as separate HUD popups

#### Scenario: Same theme id on another surface
- **WHEN** a second on-stream page loads the same preset id
- **THEN** that page uses the same theme id and matching visual language rather than a hardcoded unrelated palette

### Requirement: Alert is an on-stream surface of the same theme
A selectable overlay theme SHALL cover chat, leaderboard, and the alert splash surface. `/overlay/alert` SHALL follow the active preset when `preset` is omitted, honor a valid `preset` pin, and accept the same `preview_background` values as chat when loaded in Studio preview.

#### Scenario: Unpinned alert follows activation
- **WHEN** `/overlay/alert` has no `preset` query and the active preset changes
- **THEN** the alert page applies the newly active theme without a URL change

#### Scenario: Studio preview of alerts
- **WHEN** Studio preview targets the alert surface with `preview=sample`
- **THEN** the iframe shows a fictitious splash, reflects the draft preset `surfaces.alerts.image_size_pct` through the preview query when set, and MUST NOT consume live `/ws` `alert` frames as the only preview content

### Requirement: Visible rewarded messages receive transient feedback
When the chat overlay receives an award alert with `message_platform` and `message_id`, it SHALL find a visible row only by that exact pair. A matching row SHALL show the award name or positive points and an emphasized border for 2.5 seconds. The overlay MUST NOT recreate an expired or removed row, and MUST NOT guess a match from viewer name or message text. Repeated awards MAY restart the feedback on the same visible row. Reduced-motion mode SHALL use static emphasis without pulsing movement.

#### Scenario: Rewarded row remains visible
- **WHEN** message `twitch`/`abc` is visible and its award alert arrives
- **THEN** only that row receives the transient award treatment and points label

#### Scenario: Rewarded row already expired
- **WHEN** no visible row matches the award message reference
- **THEN** the chat queue remains unchanged and no historical message is inserted

#### Scenario: No stable message id
- **WHEN** an award alert omits `message_id`
- **THEN** the overlay does not guess a row to highlight

### Requirement: Chat chrome uses its surface opacity
The chat overlay SHALL resolve panel opacity from `surfaces.chat.panel_opacity`, normally falling back to the preset shared `style.panel_opacity`. When a legacy cockpit preset has shared zero and no chat override, chat chrome SHALL retain that theme's historical glass color and alpha; an explicit chat value, including zero, SHALL win. It MUST apply the resolved appearance to panel/card background chrome and MUST NOT reduce page transparency, text opacity, emotes, or image previews.

#### Scenario: Independent chat opacity
- **WHEN** a preset stores chat opacity `0.20` and leaderboard opacity `0.70`
- **THEN** chat chrome uses `0.20` without changing leaderboard rendering

#### Scenario: Untouched legacy cockpit chat
- **WHEN** a cockpit preset has shared opacity `0` and no chat opacity override
- **THEN** chat chrome retains that theme's historical dark glass rather than becoming transparent

### Requirement: Empty chat avatars use the resolved viewer portrait
When a chat overlay row has a non-empty `avatar_url`, the overlay SHALL render that image with `referrerPolicy` `no-referrer` and fall back to the existing theme placeholder if the image fails. When `avatar_url` is empty, the overlay SHALL still render the theme avatar slot using the same placeholder.

#### Scenario: Portrait resolution
- **WHEN** a message lacks a usable chat avatar
- **THEN** Live `/ws` `message` frames and `GET /api/messages/recent` history SHALL already carry a resolved `avatar_url` when the hub knows a cached or custom portrait for that identity, so Twitch lines without a platform photo can still show a face after a cache or custom upload exists.

#### Scenario: Twitch line after custom portrait
- **WHEN** a Twitch PRIVMSG has no platform avatar and the canonical viewer has a custom portrait enabled
- **THEN** the overlay row `avatar_url` is the local `/overlay/assets/{filename}` and the theme shows that image

#### Scenario: No portrait yet
- **WHEN** a first Twitch line arrives for an identity with no cache and no custom file
- **THEN** the overlay shows the existing placeholder avatar and does not invent a remote URL

### Requirement: Chat surface root fills the Browser Source rectangle

The chat overlay's top-level runtime container MUST occupy the complete Browser Source viewport with transparent page background, border-box sizing, and clipped outer overflow at any supported aspect ratio. Individual chat messages MUST remain content-sized and bottom-anchored according to the selected theme.

#### Scenario: Resize the Browser Source
- **WHEN** the chat source is rendered in landscape, square, portrait, or narrow-banner rectangles
- **THEN** the surface root follows all four viewport edges without scrollbars or a fixed aspect-ratio assumption
- **AND** message cards are not stretched to fill the frame

### Requirement: Overlay shows a short frozen cooldown row
When `/overlay` receives `command_outcome` with `status` `cooldown` or `rejected` and `hide_command_cooldown_overlay` is false, the chat overlay SHALL show the matching command line as a frozen row for a fixed 5 seconds.

#### Scenario: Cooldown rendering
- **WHEN** the overlay receives a cooldown outcome
- **THEN** The overlay MUST NOT display a live countdown, MUST NOT use a Studio slider for that duration, and MUST NOT enqueue an alert splash for the cooldown or rejected outcome.
- **AND** If the matching `message` frame has not arrived yet, the overlay SHALL apply the frozen treatment when the line appears.
- **AND** When `hide_command_cooldown_overlay` is true, the overlay MUST NOT render that frozen row.
- **AND** Successful command lines SHALL continue to follow `hide_command_messages` and the normal message cap/TTL.
- **AND** Rejected rows MAY show the short `reason_label`.

#### Scenario: Default cooldown flash
- **WHEN** hide-cooldown-overlay is false and a cooldown outcome arrives for a visible or pending command line
- **THEN** `/overlay` shows a frozen treatment for 5 seconds with no ticking timer

#### Scenario: Overlay cooldown hidden
- **WHEN** hide-cooldown-overlay is true and a cooldown outcome arrives
- **THEN** `/overlay` does not add or keep a cooldown row for that line

#### Scenario: Successful command still respects hide
- **WHEN** `hide_command_messages` is true and a command fires
- **THEN** `/overlay` does not render the successful command line

#### Scenario: Rejected nick freeze
- **WHEN** `/overlay` receives `command_outcome` status `rejected` reason `ambiguous` and the hide flag is false
- **THEN** `/overlay` shows a frozen row for 5 seconds including the clarify label
- **AND** no alert splash is enqueued

### Requirement: Restrained snow and banner entry
Polar Night chat SHALL vary the position, drift and duration of a brief snow effect per new message. Banner layouts across themes SHALL open once from a centered horizontal strip without flashing or changing playback timing. Both effects SHALL be static under reduced motion.

#### Scenario: New seasonal chat row
- **WHEN** a message arrives in Polar Night with motion enabled
- **THEN** snow drifts briefly near the frosted edge and fades away without looping

#### Scenario: Banner appears
- **WHEN** a banner enters with motion enabled
- **THEN** the strip widens and opens vertically to show the full banner without stretching its contents

#### Scenario: Reduced motion
- **WHEN** reduced motion is requested
- **THEN** the frost remains static and the complete banner appears immediately

### Requirement: Individual Polar Night frost
Polar Night chat SHALL vary the static snowflake and ice positions independently across messages and keep each row's decoration stable, including under reduced motion.

#### Scenario: Neighboring messages after entry
- **WHEN** messages with different identities are visible after entry
- **THEN** their frost patterns vary and remain stationary while the rows are displayed
- **AND** restoring the same platform and message ID restores the same frost placement
