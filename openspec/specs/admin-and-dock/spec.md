# Admin Console And OBS Dock

## Purpose

Gives the streamer a local admin console to connect platforms and style OBS, plus a messages-only Custom Browser Dock that is not part of the program output.

## Requirements

### Requirement: Viewer reward terminology
The Live contract workflow SHALL be labelled “Зрительские награды” in Russian and “Viewer rewards” in English. Related status, error, confirmation, and progression labels MUST use reward terminology consistently. Existing API paths, identifiers, reward history, and settlement behavior MUST remain compatible.

#### Scenario: Open the reward workspace
- **WHEN** the operator opens Live in either supported locale
- **THEN** the former Contracts tab and its messages use viewer reward terminology
- **AND** announcing, awarding, repeating, and closing a reward retain their existing behavior

### Requirement: Command audio monitoring in the application
The admin SHALL expose one labelled, keyboard-accessible setting for playing command and automatic-greeting sounds in the app, default enabled and independent of message notifications. While enabled, live command and greeting alert events SHALL play their existing custom sound file or built-in tone at the event's volume, throughout admin navigation and without an OBS overlay being open. Safe custom files MUST take precedence over built-in tones; silence and zero volume MUST remain silent. Award, progression, and contract alerts MUST NOT acquire audible app playback from this setting. No speech synthesis SHALL be added. The setting MUST NOT be split into separate command and greeting controls.

#### Scenario: Command voice clip
- **WHEN** a live command alert with a stored sound file arrives while app command audio is enabled
- **THEN** the app plays that clip at its configured volume
- **AND** the same command remains independently audible in the alert overlay

#### Scenario: Greeting voice clip
- **WHEN** a live automatic-greeting alert with a stored sound file arrives while the same setting is enabled
- **THEN** the app plays that greeting clip at its configured volume
- **AND** award, progression, and contract alerts stay silent in the app

#### Scenario: Disable monitoring
- **WHEN** the operator saves the setting as disabled
- **THEN** active app command audio and pending playback stop
- **AND** overlay audio and message notification settings are unaffected

#### Scenario: Playback recovery
- **WHEN** autoplay is blocked or an audio asset cannot play
- **THEN** admin navigation and live event processing remain usable
- **AND** blocked autoplay has a visible, keyboard-accessible recovery action
- **AND** recovery does not replay stale commands

#### Scenario: Burst and lifecycle
- **WHEN** multiple alerts arrive, the connection reconnects, or the app closes
- **THEN** playback uses a bounded queue with the existing alert scheduling policy, avoids overlapping command clips, never restores historical sounds, and releases timers and audio resources on shutdown

### Requirement: Admin console manages live operation, audience, OBS setup, and settings
The admin page at `/` SHALL provide persistent workspaces named Live, Audience, Interactive, Studio, Settings, and About. Live SHALL contain current operational status and switchable Messages, Leaderboard, and current Statistics views, including the hot active-preset control. Audience SHALL provide the implemented viewer search, detail, merge, leaderboard, and stream-session workflows, plus the award catalog. Studio SHALL provide a surface-centric preview and appearance editor, Publish for overlay drafts, and Add to OBS for OBS source URLs including `/overlay/alert` and `/dock/messages`. Settings SHALL provide Twitch, YouTube, VK, network proxy, interface language, message sound, `hide_command_messages`, `hide_command_cooldown_overlay`, `streamer_display_name`, activity XP settings, diagnostics, about information, and implemented data-management controls.

#### Scenario: Open admin without a route
- **WHEN** the operator opens `/` without a recognized hash route
- **THEN** the Live workspace is selected and current navigation state is exposed accessibly

#### Scenario: Navigate with browser history
- **WHEN** the operator moves between workspaces and uses browser Back or Forward
- **THEN** the workspace matching the restored hash becomes active without a full page reload

#### Scenario: Open diagnostics from the admin header
- **WHEN** the operator activates Diagnostics in the admin header
- **THEN** Settings opens with the Diagnostics section selected and its panel visible

#### Scenario: Copy overlay URL
- **WHEN** the operator opens Studio and uses the primary copy action for chat or copies chat from Add to OBS
- **THEN** the UI shows overlay, leaderboard, and dock URLs for the current listen address (dock via Add to OBS) and can copy them

#### Scenario: Copy alert URL
- **WHEN** the operator opens Studio and selects Alerts (surface or Add to OBS)
- **THEN** the UI shows a copyable `/overlay/alert` URL for the current listen address and the source is not a disabled placeholder

#### Scenario: Hide command messages
- **WHEN** the operator enables hide command messages and saves
- **THEN** `POST /api/config/update` persists `hide_command_messages` true

#### Scenario: Hide overlay command cooldown
- **WHEN** the operator enables hide overlay command cooldown and saves
- **THEN** `POST /api/config/update` persists `hide_command_cooldown_overlay` true

#### Scenario: Save connections
- **WHEN** the operator enables Twitch with a channel and saves
- **THEN** `POST /api/config/update` persists those settings and the Twitch connector picks them up without a process restart

#### Scenario: Save activity settings
- **WHEN** the operator sets activity interval 120, session limit 5, and activity XP 2 and saves
- **THEN** `POST /api/config/update` persists those activity fields and they apply to new counted lines without a process restart

#### Scenario: Save streamer name
- **WHEN** the operator saves streamer display name `Jake` in Settings
- **THEN** `POST /api/config/update` persists `streamer_display_name` `Jake`

### Requirement: Interface language is Russian or English
Admin and dock SHALL share locale catalogs. The operator MAY choose Russian or English in Interface settings. Time display SHALL use a 24-hour clock (`ru-RU` or `en-GB`) without AM/PM.

#### Scenario: Switch language
- **WHEN** the operator selects English
- **THEN** admin chrome and dock empty-state copy render in English

### Requirement: Dock is a messages-only live log
`/dock/messages` SHALL show a compact live list, restore up to 100 recent messages, preserve manual scroll position near the threshold, and reconnect on WebSocket drop (backoff 500 ms to 10 s). The dock MUST NOT be required on the program overlay URL. Restored command lines SHALL include accepted or frozen outcome chrome when the process still holds that outcome.

#### Scenario: Dock reload
- **WHEN** the dock page loads with history available
- **THEN** up to 100 recent messages are shown and new `/ws` messages append

#### Scenario: Dock reload restores frozen command
- **WHEN** the dock reloads while a command cooldown is still active in the same process
- **THEN** the matching recent command line shows frozen chrome and remaining time

### Requirement: Admin and dock show accepted versus frozen command lines
Live Messages and `/dock/messages` SHALL mark a matched command line as accepted when its outcome is `fired`, including `show_leaderboard` with no splash, and as frozen when `command_outcome` is `rejected` or `cooldown`. Accepted rows SHALL show a checkmark status control that is not a button, with a localized accessible name equivalent to command accepted, and MUST NOT show the previous text chip “Command accepted” / “Команда принята”. Frozen cooldown and rejected rows SHALL show a snowflake status control that is not a button, plus the existing compact live countdown or localized reject reason beside the snowflake. Frozen cooldown rows SHALL show a live countdown of remaining cooldown time. Rejected rows SHALL show the localized reason label and MUST NOT show a cooldown countdown unless status is `cooldown`. Accepted rows MUST NOT show a countdown. Overlay chat MUST NOT use this countdown. After a page reload, while the same process is still running, admin and dock SHALL restore those statuses from recent messages plus the process-local outcome map, including rejected outcomes restored the same way as cooldown. A process restart SHALL clear restored outcomes, matching in-memory cooldown.

#### Scenario: Accepted leaderboard command
- **WHEN** `!leaderboard` fires
- **THEN** admin and dock mark that line accepted with a checkmark and without a countdown or text chip

#### Scenario: Frozen countdown
- **WHEN** the same viewer sends `!gg` during cooldown
- **THEN** admin and dock mark the second line frozen with a snowflake and tick remaining seconds beside it

#### Scenario: Ambiguous like in the dock
- **WHEN** a dock client receives `rejected` / `ambiguous` for `!like alicx`
- **THEN** that line shows a snowflake, frozen chrome, and the clarify label

#### Scenario: Reload while process lives
- **WHEN** the operator reloads admin or dock before cooldown expires
- **THEN** the frozen line still shows remaining time from the in-memory map

### Requirement: Settings can hide overlay cooldown rows
Settings SHALL offer a boolean control for `hide_command_cooldown_overlay` next to `hide_command_messages`, saved through `POST /api/config/update`. Default SHALL be false (show a short overlay cooldown). Copy SHALL explain that this only hides frozen cooldown rows on `/overlay`, not admin or dock, and is independent of hiding successful command lines.

#### Scenario: Hide overlay cooldown
- **WHEN** the operator enables hide overlay cooldown and saves
- **THEN** `POST /api/config/update` persists `hide_command_cooldown_overlay` true

### Requirement: Deletion controls appear only for stable source IDs
Admin and dock SHALL offer delete only when a message has a non-empty platform plus source `id`. Deletion SHALL call `POST /api/messages/delete` and then remove the row when `message_deleted` arrives.

#### Scenario: Message with id
- **WHEN** a Twitch message with a source id is shown in admin
- **THEN** a delete control is available

#### Scenario: Message without id
- **WHEN** a displayed line has no stable source id
- **THEN** the UI does not invent a fallback id for deletion

### Requirement: Admin new-message sound is optional
When message sound is enabled, the admin console SHALL play the selected preset on a new live message after the browser has allowed audio. Sound MUST NOT wait until the settings dialog is opened.

#### Scenario: Sound enabled
- **WHEN** message sound is enabled and a new chat event arrives
- **THEN** the selected sound plays without opening Interface settings

### Requirement: Studio selection is a single on-stream surface
Studio SHALL keep one selected on-stream surface among chat, leaderboard, and alerts. That selection MUST retarget the preview iframe, MUST show only inspector fields that apply to that surface, and MUST bind the primary Follow-active copy action to that surface's URL. Studio MUST NOT keep a second independent surface or source selector that can disagree with the preview.

The surface selector SHALL expose icon and text labels with a non-color selected cue. On wide viewports it SHALL be collapsible to an icon rail and remember that local preference. On compact viewports it SHALL remain a horizontal labeled selector regardless of the wide-layout preference.

#### Scenario: Select leaderboard
- **WHEN** the operator selects the leaderboard surface
- **THEN** the preview iframe loads `/overlay/leaderboard` with `preview=sample` and the current unsaved appearance query, showing a fictitious top-5
- **AND** the primary copy action copies the leaderboard Follow-active URL
- **AND** chat-only queue fields are hidden and leaderboard period, font override, and layout are shown

#### Scenario: Select chat
- **WHEN** the operator selects the chat surface
- **THEN** the preview iframe loads `/overlay` with `preview=sample` (or live chat only if that mode is chosen from preview overflow)
- **AND** the preview does not embed the leaderboard or alert page

#### Scenario: Select alerts
- **WHEN** the operator selects the alerts surface
- **THEN** the preview iframe loads `/overlay/alert` with `preview=sample` and a fictitious splash
- **AND** the primary copy action copies the alert Follow-active URL
- **AND** Studio essentials show the preset alert image size slider (25–300 percent) and hide chat-only queue fields

#### Scenario: Dock is not a themed surface
- **WHEN** the operator opens Studio's on-stream surface list
- **THEN** the list does not include the message dock as a previewable themed surface
- **AND** overlay theme controls MUST NOT apply to `/dock/messages`

#### Scenario: Collapse and restore the surface rail
- **WHEN** the operator collapses the surface selector on a wide viewport and later returns to Studio
- **THEN** the selector restores as an icon rail with accessible names and hover or focus tooltips
- **AND** the selected surface remains identifiable without relying on color alone

### Requirement: Studio offers Essentials and All settings density modes
Studio SHALL offer Essentials and All settings as two views of the same selected surface and the same in-memory draft. Switching modes MUST NOT reset the draft, surface selection, or scroll the page to the beginning. The local mode preference SHALL be restored on the next visit.

Essentials SHALL keep surface selection, preview, look selection, visual theme, selected-surface font, selected-surface timing or period, Publish, and OBS setup reachable. All settings SHALL additionally reveal raw and pinned URLs, preview dimensions and backdrop, Advanced appearance fields, and preset CRUD.

#### Scenario: Change mode with an unpublished draft
- **WHEN** the operator changes a theme in Essentials, switches to All settings, and returns to Essentials
- **THEN** the same unpublished theme remains in the draft and preview
- **AND** no server update or preset activation occurs because of the mode switch

### Requirement: Studio inspector discloses appearance in layers
The Studio inspector SHALL show essential look controls first: a visual theme picker for the supported overlay themes, font size for the selected surface, and chat message duration when chat is selected. Every appearance control that exists today SHALL remain reachable under an explicit More or Advanced disclosure, including spacing, platform marker, text edge, font family, line height, panel color and opacity, panel image and fit, borders, queue cap, reset-to-theme, and preset add/rename/duplicate/delete.

#### Scenario: First inspector view
- **WHEN** the operator opens Studio with a published single-look configuration and chat selected
- **THEN** theme, chat font size, and message duration are visible without opening Advanced
- **AND** panel image, text-edge strength, and max-messages are not required to be visible until Advanced is opened

#### Scenario: Advanced retains customization
- **WHEN** the operator opens Advanced while chat is selected
- **THEN** the existing chat appearance fields remain available and still update the draft preview

#### Scenario: Duration chips map to TTL
- **WHEN** the operator chooses a chat duration of 8 seconds, 20 seconds, or until replaced
- **THEN** the draft `message_ttl_seconds` becomes 8, 20, or 0 respectively
- **AND** a stored TTL that is none of those values remains editable from Advanced without being silently rewritten

#### Scenario: Leaderboard period is one control
- **WHEN** the operator changes the leaderboard ranking period in Studio
- **THEN** that single control updates the leaderboard Follow-active and pinned URLs
- **AND** Studio MUST NOT present a second independent period selector for the same surface

### Requirement: Add to OBS is a dismissible setup sheet
Studio SHALL offer an Add to OBS sheet that contains Browser Source install steps once, Follow-active copy for chat, leaderboard, and alerts, pinned-copy access, the operator-only message dock URL and Custom Browser Dock help, and source-specific options such as leaderboard period. The sheet SHALL open on the first visit to Studio in that browser or desktop webview until the operator dismisses it, and MUST remain reopenable from Studio afterward. Shared Browser Source steps MUST NOT be repeated once per source.

Studio SHALL distinguish setup outcomes: closing the sheet only records that it was seen, Later records a skipped state, and Done records completion. Seen and skipped states SHALL keep a compact setup reminder in Essentials; completion SHALL hide that reminder. A persistent OBS setup action SHALL reopen the sheet in every state. Existing dismissed boolean preferences SHALL migrate without unexpectedly reopening onboarding.

#### Scenario: First Studio visit
- **WHEN** the operator opens Studio and has not dismissed Add to OBS in that browser or webview
- **THEN** the sheet is shown with chat Browser Source steps and a chat Follow-active copy control

#### Scenario: Dismiss and reopen
- **WHEN** the operator dismisses Add to OBS and later opens the Add to OBS control
- **THEN** the sheet opens again with the same copyable URLs
- **AND** the next Studio visit in that browser or webview does not auto-open the sheet

#### Scenario: Close is not completion
- **WHEN** the operator closes the setup sheet with its close control, Escape, or backdrop
- **THEN** the sheet does not auto-open on the next visit
- **AND** Essentials keeps a compact OBS setup reminder that can reopen it

#### Scenario: Mark setup done
- **WHEN** the operator chooses Done
- **THEN** the compact reminder is hidden
- **AND** the persistent OBS setup action remains available

#### Scenario: Copy alert URL from Add to OBS
- **WHEN** the operator chooses Alerts in Add to OBS
- **THEN** the UI shows a copyable `/overlay/alert` URL for the current listen address and the source is not a disabled placeholder

#### Scenario: Dock stays operator-only
- **WHEN** the operator chooses the message dock in Add to OBS
- **THEN** the UI shows the dock URL and Custom Browser Dock help
- **AND** MUST NOT apply overlay theme controls to that URL

### Requirement: Studio edits a look; Live activates the on-air look
Studio SHALL NOT include a toolbar hot control that activates `overlay.active_preset_id`. Live SHALL keep the existing hot active-preset control. When the look being edited in Studio is not the active preset, Studio SHALL offer a Use on stream action that calls `POST /api/overlay/activate` with that look's `preset_id`. While only one overlay look exists, Studio MUST NOT require preset add/rename/duplicate/delete controls to be visible; those actions MUST remain reachable when more than one look exists or from an overflow menu.

#### Scenario: Single look
- **WHEN** the operator opens Studio with exactly one overlay preset
- **THEN** Publish is available for appearance drafts
- **AND** add/rename/duplicate/delete are not required in the primary inspector chrome

#### Scenario: Use on stream
- **WHEN** the operator is editing a non-active look and activates Use on stream
- **THEN** the client calls `POST /api/overlay/activate` with that look's `preset_id` when the Studio draft is clean
- **AND** progress and success or failure are reported on that control

#### Scenario: Unpublished look cannot activate stale settings
- **WHEN** the operator is editing a non-active look and Studio has unpublished changes
- **THEN** Use on stream is disabled
- **AND** the UI explains that the look must be published first

#### Scenario: Live still switches the on-air look
- **WHEN** the operator selects a different active preset in the Live hot control
- **THEN** the activation request starts immediately without requiring Studio Publish or Settings Save

### Requirement: Appearance preview offers a shared backdrop set
The Studio preview SHALL let the operator choose a backdrop from white, checkerboard, game footage, and black. Those controls MAY live in preview overflow rather than the always-visible canvas toolbar. Labels MUST describe contrast purpose rather than an uploaded OBS scene. The preview iframe MUST pass the matching `preview_background` query value. Stored preference `busy` MUST map to game footage.

#### Scenario: Backdrop options
- **WHEN** the operator opens the Studio preview background control
- **THEN** the options are white, checkerboard, game footage, and black, in that order

#### Scenario: Restored busy preference
- **WHEN** a previously stored preview background value is `busy`
- **THEN** the control shows game footage and the iframe uses `preview_background=scene`

#### Scenario: Leaderboard uses the same backdrops
- **WHEN** the operator switches Studio to Leaderboard and chooses checkerboard
- **THEN** the preview iframe loads the leaderboard page with `preview_background=checker`

### Requirement: Appearance studio previews the selected on-stream surface
The Studio preview SHALL follow the single selected on-stream surface. Changing the surface MUST retarget the preview iframe and MUST show only settings that apply to that surface (chat queue/TTL/platform marker versus leaderboard period, font override, and layout versus alerts portrait image size and alert font override). Preview messages, ranking rows, and alert splashes MUST be fictitious samples by default, not live chat, live viewer stats, or live `/ws` alert frames. A Replay control SHALL reload the sample for the selected surface.

#### Scenario: Switch to leaderboard preview
- **WHEN** the operator selects Leaderboard
- **THEN** the preview iframe loads `/overlay/leaderboard` with `preview=sample` and the current unsaved appearance query, showing a fictitious top-5

#### Scenario: Chat preview unchanged in kind
- **WHEN** the operator selects Chat
- **THEN** the preview iframe loads `/overlay` with `preview=sample` (or live chat if that existing mode is chosen from preview overflow) and does not embed the leaderboard

#### Scenario: Per-surface font
- **WHEN** the operator sets a leaderboard font size different from the preset chat font size and the preview is on Leaderboard
- **THEN** the preview reflects the leaderboard font size without changing the chat font shown when switching back to Chat

### Requirement: New stream requires confirmation
The admin chrome SHALL offer a New stream action. The system MUST NOT start a new session until the operator confirms. The confirmation dialog SHALL include an optional stream title. Opening it SHALL request `GET /api/sessions/title-suggestion` and place a returned title into the field only while the operator has not edited the field. Dismissing the dialog MUST NOT start a session. Confirming SHALL call `POST /api/sessions/start` with the current title, including an empty title. After success, session counters on the Audience view and session leaderboard SHALL reset while day and all-time counters remain.

#### Scenario: Accidental click
- **WHEN** the operator activates New stream and dismisses the confirmation
- **THEN** the current session stays open and session counters are unchanged

#### Scenario: Confirmed new stream
- **WHEN** the operator confirms New stream
- **THEN** the client calls `POST /api/sessions/start` and session totals on the Audience view are empty

#### Scenario: Prefill does not overwrite an edit
- **WHEN** a title suggestion arrives after the operator has changed the title field
- **THEN** the edited title stays in the field

### Requirement: Admin actions expose their persistence timing
The admin SHALL distinguish hot actions that apply immediately, Studio fields that remain local until Publish, and Settings forms that remain local until Save. The UI MUST NOT present one global Save action for unrelated workspaces. Studio appearance fields remain drafts until Publish. Activating a look from Live or from Studio Use on stream is a hot action.

#### Scenario: Hot preset selection
- **WHEN** the operator selects a different active preset in the Live hot control
- **THEN** the activation request starts immediately, the initiating control shows progress, and success or failure is reported without requiring Publish or Save

#### Scenario: Edit Studio draft
- **WHEN** the operator changes a preset appearance field
- **THEN** Studio preview reflects the draft while the live overlay remains unchanged and Publish becomes available

#### Scenario: Leave dirty Studio draft
- **WHEN** the operator navigates away or closes the page with unpublished Studio edits
- **THEN** in-app workspace navigation uses a localized CommRelay confirmation dialog before discarding those edits
- **AND** Cancel keeps the operator in Studio with the draft and previous focus intact
- **AND** browser reload or window close may use the browser-required native `beforeunload` prompt

#### Scenario: Edit cold setting
- **WHEN** the operator changes language, sound, platform, proxy, or another Settings field
- **THEN** the persisted configuration remains unchanged until the relevant Save action succeeds

### Requirement: Live status reports only observable application facts
Live SHALL summarize connector state, WebSocket browser-client count, and current session data using available status and viewer APIs. It MUST NOT claim that an OBS source is visible, active in a scene, or healthy without OBS integration.

#### Scenario: Browser Source client connects
- **WHEN** a WebSocket client is counted by CommRelay
- **THEN** the console labels it as a connected overlay or browser client rather than an OBS scene-visibility signal

#### Scenario: No historical samples exist
- **WHEN** the operator opens current Statistics and only aggregate viewer/session data is available
- **THEN** the console shows supported current aggregates and does not fabricate a historical time-series chart

### Requirement: Existing capabilities remain reachable after redesign
Every workflow available before the redesign SHALL remain reachable from one of the four workspaces or an associated dialog, including message deletion, sound, localization, platform connection, proxy, diagnostics, about, viewer detail/merge, new stream, preset management, asset upload, and OBS URL copy.

#### Scenario: Feature inventory smoke check
- **WHEN** the redesigned console is loaded with all supported connectors and viewer storage enabled
- **THEN** each implemented pre-redesign workflow has a visible entry point and no mock-only command or splash control is presented as functional

### Requirement: Interactive hosts commands and Audience hosts awards
Interactive SHALL offer Commands and Audience SHALL offer Awards lists separate from the viewers people workspace. Each catalog SHALL support create, edit, enable (commands), cooldown (commands), aliases (commands), points (awards), splash text, sound, custom image, custom sound file, volume, layout, image fit, image size, and delete. Catalog editors MUST NOT appear in the dock.

#### Scenario: Open commands
- **WHEN** the operator opens Interactive Commands
- **THEN** seeded or operator-defined commands are listed and can be edited without leaving `/`

#### Scenario: Edit aliases
- **WHEN** the operator opens the command editor for `heat`
- **THEN** aliases can be added or cleared without leaving the editor

### Requirement: Catalog editors expose templates, media, and layout
Command and award editors SHALL show the available template variables `{viewer}`, `{streamer}`, `{points}`, and `{message}`, insert the chosen variable into the splash field on activation, and show a preview that substitutes sample viewer `Alice`, the current `streamer_display_name` or a localized sample streamer name when empty, sample points, and a short sample message. The image area SHALL preview the effective alert graphic: the source-appropriate built-in emblem when no file is selected and the custom image after upload. Its localized helper text MUST explain that clearing a custom image restores the built-in graphic. Image upload SHALL use `kind` `alert_image` and offer a clear action. Sound SHALL keep the built-in select plus an optional custom file using `kind` `alert_sound`, a Play/Stop preview, and a volume control 0–100. Layout SHALL be a choice of card, banner, or fullscreen. Image fit SHALL be a choice of cover, contain, fill, or tile. Image size SHALL be a slider from 25–300 percent that scales the built-in or custom primary graphic inside the alert frame. File inputs MUST remain keyboard reachable and labeled, MUST expose a visible focus indicator, and dynamic field errors MUST be associated with their controls. Newly uploaded files SHALL be treated as provisional until save; clear, replacement, catalog navigation, normal page unload, and item deletion SHALL request reference-safe cleanup through the overlay-asset delete action. On a stacked narrow layout, pointer selection of a catalog item SHALL reveal the editor while list keyboard navigation SHALL retain focus in the list.

#### Scenario: Insert viewer variable
- **WHEN** the operator activates `{viewer}` in the command editor
- **THEN** `{viewer}` is inserted into the splash template field

#### Scenario: Preview uses streamer name
- **WHEN** `streamer_display_name` is `Jake` and the template contains `{streamer}`
- **THEN** the editor preview contains `Jake`

#### Scenario: Command preview has no custom file
- **WHEN** the operator edits command `gg` without an uploaded image
- **THEN** the image area previews the stable `gg` built-in command signal

#### Scenario: Award preview has no custom file
- **WHEN** the operator edits award `spotter` without an uploaded image
- **THEN** the image area previews the stable Spotter medal

#### Scenario: Clear custom image
- **WHEN** the operator clears a saved or provisional custom image
- **THEN** the image area immediately returns to the effective built-in graphic

#### Scenario: Clear an unsaved upload
- **WHEN** the operator uploads an image and clears it before saving the catalog item
- **THEN** the editor requests deletion of the provisional filename and the server deletes it only when no other record references it

#### Scenario: Select an award on a narrow screen
- **WHEN** the operator uses a pointer to select an award while the catalog columns are stacked
- **THEN** the editor header and fields are brought into the viewport

### Requirement: Audience table headers are a distinct sortable surface
The Audience viewers table header SHALL use a distinct surface or edge from the body while keeping header text contrast. XP, Messages, and Streams SHALL be sort buttons. The unsorted table SHALL keep the server last-activity order. The first activation of a numeric column SHALL sort that column descending; a second activation SHALL sort ascending; a third SHALL restore last-activity order. XP and Messages sort using the selected period. Streams sort using lifetime `session_count` and MUST NOT follow the selected period. The active column SHALL expose `aria-sort` (`ascending`, `descending`, or `none`). The selected column and direction SHALL persist in the current browser or WebView and MUST NOT be written to SQLite or `config.json`. An invalid stored preference SHALL fall back to last-activity order. A previously stored Score sort preference SHALL be treated as XP.

#### Scenario: First sort by score
- **WHEN** the operator activates XP while the table is in last-activity order
- **THEN** rows are ordered by the selected period's `xp` descending and XP reports `aria-sort` `descending`

#### Scenario: Cycle back to activity
- **WHEN** XP is already sorted ascending and the operator activates XP again
- **THEN** rows return to last-activity order and XP reports `aria-sort` `none`

#### Scenario: Restore sort preference
- **WHEN** the operator sorted Messages descending, closed the console, and reopens Audience in the same browser or WebView
- **THEN** Messages is again sorted descending for the current period

#### Scenario: First sort by streams
- **WHEN** the operator activates Streams while the table is in last-activity order
- **THEN** rows are ordered by `session_count` descending and Streams reports `aria-sort` `descending`

#### Scenario: Restore streams sort preference
- **WHEN** the operator sorted Streams descending, closed the console, and reopens Audience in the same browser or WebView
- **THEN** Streams is again sorted descending

### Requirement: Audience directory shows participating streams
The Audience viewers table SHALL include a localized Streams column (Russian **Эфиры**) that displays each viewer's `session_count`. Changing the session/day/all-time period MUST NOT change the Streams values. The period hint SHALL state that XP and message columns follow the selected period and that Streams does not.

#### Scenario: Period filter leaves streams unchanged
- **WHEN** the operator switches the Audience period from session to all-time
- **THEN** Streams cell values stay the same while XP and Messages update to the selected period

#### Scenario: Empty participation
- **WHEN** a listed viewer has `session_count` 0
- **THEN** the Streams cell shows 0

### Requirement: Audience row activation opens the viewer card
A single pointer activation on an Audience viewer row SHALL open that viewer's card (wide inspector or compact sheet). The display name SHALL be a semantic button that opens the same card. Enter and Space on the focused row or name control SHALL open the same card. The Actions column MUST NOT be present. A decorative chevron MAY remain and MUST be hidden from assistive technology.

#### Scenario: Click row on a wide layout
- **WHEN** the Audience directory is shown at a wide desktop width and the operator activates a viewer row
- **THEN** that viewer is selected and its card loads in the inspector without a separate Actions control

#### Scenario: Keyboard open
- **WHEN** a viewer row or its name control is focused and the operator presses Enter or Space
- **THEN** that viewer's card opens

### Requirement: Audience list shows unique platform icons
The Audience Platforms column SHALL render one compact SVG icon per unique platform id from the list payload. Each icon MUST expose a localized accessible name and tooltip. The column MUST NOT rely on color alone and MUST NOT keep a permanent visible text label beside each icon. When `platforms` is empty, the column SHALL use a localized empty state rather than inventing a platform.

#### Scenario: Merged profile icons
- **WHEN** the list payload for a viewer has `platforms` `["twitch","youtube"]`
- **THEN** the row shows Twitch and YouTube icons, each with an accessible name, and no permanent "Twitch" / "YouTube" text in the cell

#### Scenario: Unknown platform id
- **WHEN** `platforms` includes an unrecognized id
- **THEN** that id still appears as an identifiable icon with the raw id as its accessible name

### Requirement: Audience New stream is separate from filters
The confirmed New stream action in Audience SHALL remain keyboard reachable and MUST NOT sit inside the period/search filter group. It SHALL remain visually distinct from those filters at supported desktop widths. Confirmation and session-reset behavior MUST stay unchanged.

#### Scenario: Audience desktop toolbar
- **WHEN** the Audience viewers view is shown at a supported desktop width
- **THEN** New stream is aligned with the toolbar actions and is not grouped with the period select or search field

### Requirement: Messages offer Reward next to delete
Live Messages and `/dock/messages` SHALL show a Reward control on rows that have a stable `user_id`, in addition to delete when a source `id` exists. Reward SHALL open a picker of award types other than `like`, not a stack of per-type buttons on the row. When award id `like` exists, those rows SHALL also show a Streamer Like control as an icon button with a visible accessible name, placed with Reward and Delete, that grants `like` without opening the picker. On both surfaces, Reward SHALL be an icon-only medal button and Delete SHALL be an icon-only trash button, each with a localized accessible name and hover/focus tooltip matching Streamer Like. All three buttons SHALL occupy matching 28px squares with 16px icons. The picker MUST be usable in a height-capped dock: header stays put, the list scrolls, and the menu MUST stay fully inside the dock viewport even when Reward is a 28px icon on the right edge (it MAY grow left from that control). Action controls on a row MUST remain on one unwrapped cluster; grant feedback and command-status controls MUST NOT wrap Reward, Streamer Like, or Delete onto a new line. Command-status checkmark or snowflake SHALL sit immediately left of that action cluster and MUST NOT use action-button chrome.

#### Scenario: Reward then delete still available
- **WHEN** a message has both source `id` and `user_id`
- **THEN** both Delete and Reward are available

#### Scenario: Dock icons
- **WHEN** a dock row has identity and a source id
- **THEN** Streamer Like, Reward, and Delete are icon buttons with accessible names
- **AND** Reward and Delete have no visible text label

#### Scenario: Dock picker stays in viewport
- **WHEN** the operator opens Reward from the medal icon at the right edge of a ~400px dock
- **THEN** the picker stays fully inside the dock viewport
- **AND** award names are not clipped by the panel edge

#### Scenario: Live matches dock icons
- **WHEN** the same row is shown in Live Messages
- **THEN** Reward and Delete use the same medal and trash icons and button dimensions as in the dock
- **AND** Streamer Like remains an icon

#### Scenario: Streamer Like beside Reward
- **WHEN** a dock or Live row has a stable `user_id` and award `like` exists
- **THEN** Streamer Like, Reward, and Delete (when the source id exists) are all available
- **AND** activating Streamer Like posts `POST /api/awards/grant` with `award_id` `like`

#### Scenario: Like missing
- **WHEN** award `like` is absent
- **THEN** Streamer Like is not shown and Reward still opens the remaining-type picker

### Requirement: Active Live data follows leaderboard events
The admin SHALL apply a `leaderboard` WebSocket frame to Live Leaderboard only when its `period` matches the selected period. A hidden Live tab SHALL retain the latest matching snapshot without unnecessary rendering and SHALL render or fetch current data when opened. When Statistics is active, leaderboard changes SHALL trigger a debounced refresh no more than once per second; when hidden, Statistics SHALL refresh on its next open. The existing HTTP reads SHALL remain the initial and reconnect recovery source.

#### Scenario: Matching live period
- **WHEN** Live Leaderboard displays `session` and receives a `session` leaderboard frame
- **THEN** its rows update without the operator pressing Refresh

#### Scenario: Different period
- **WHEN** Live Leaderboard displays `day` and receives a `session` frame
- **THEN** the visible day ranking is not replaced by session rows

#### Scenario: Statistics burst
- **WHEN** Statistics is active and several leaderboard frames arrive within one second
- **THEN** the admin performs at most one debounced statistics refresh in that interval

### Requirement: Reward action reports success in context
After a successful grant, Live and dock SHALL close the picker if it was open, announce a localized success containing the award name and positive points, and keep the source row available unless separately deleted. Streamer Like SHALL become unavailable for another grant on that row when `like` is in `granted_award_ids` or the grant that just succeeded was `like`. Reward SHALL remain available so other types can still be granted. The picker SHALL mark already-granted types as not choosable and MUST still list them. That announcement MUST NOT change the wrapping of the row's action buttons: Reward, Streamer Like, and Delete SHALL stay in the same positions relative to the username line as before the grant. HTTP 409 SHALL be treated as already granted: disable or dim that award's control, announce that it was already granted, and MUST NOT look like a retryable transport error. Other failures SHALL keep an actionable error and allow retry.

#### Scenario: Advice granted
- **WHEN** the operator chooses Advice and the grant request succeeds
- **THEN** the row reports a localized Advice `+points` success through visible feedback and an accessible live region
- **AND** Reward and Delete do not move to a new line
- **AND** Advice is not choosable again in that row's picker

#### Scenario: Streamer Like granted
- **WHEN** the operator activates Streamer Like and the grant succeeds
- **THEN** the row reports a localized Streamer Like `+points` success
- **AND** Streamer Like is no longer activatable on that row
- **AND** Reward remains available for other types

#### Scenario: Duplicate like
- **WHEN** Streamer Like is activated and the server returns HTTP 409
- **THEN** Streamer Like becomes inactive on that row
- **AND** the row does not present the ordinary grant-failed retry copy as the only explanation

#### Scenario: Grant fails
- **WHEN** the grant request fails with a non-conflict error
- **THEN** the picker or row shows an error and the operator can retry without reloading

#### Scenario: Reload restores granted like
- **WHEN** recent messages include `granted_award_ids` `["like"]`
- **THEN** Streamer Like on that row is not activatable after load

### Requirement: Settings expose activity instead of points per message
Settings SHALL offer integer fields for `activity_interval_seconds`, `activity_session_limit`, and `activity_xp` with the same validation as config-store. The operator-facing copy SHALL describe a silent per-viewer interval and session cap, not XP per chat line. The previous points-per-message control MUST NOT remain as the progress setting. Live Leaderboard, Statistics, viewer cards, and the dock MUST label the contribution value as XP.

#### Scenario: Open settings
- **WHEN** the operator opens Settings after this change
- **THEN** activity interval, session limit, and activity XP are editable and points per message is not offered as the progress control

#### Scenario: Viewer card
- **WHEN** the operator opens a viewer card
- **THEN** session, day, and all-time contribution values are labeled as XP

### Requirement: Catalog selection is persistent and distinguishable
Commands and Awards lists SHALL show the currently edited item with a persistent selected state distinguishable from hover by more than color alone. The selected row SHALL use appropriate selection semantics and remain selected while its editor is open.

#### Scenario: Select an award
- **WHEN** the operator opens an award from the Audience catalog and moves the pointer away
- **THEN** that award remains visibly and semantically selected

### Requirement: New stream aligns with the Live toolbar
The existing confirmed New stream action SHALL align in the same Live toolbar row as the other hot controls at supported desktop widths without changing its confirmation or reset behavior.

#### Scenario: Live desktop toolbar
- **WHEN** the Live workspace is shown at a supported desktop width
- **THEN** New stream is vertically aligned with the other toolbar actions and remains keyboard reachable

### Requirement: Audience directory shows viewer portraits
Each Audience viewer row SHALL show a compact portrait beside the display name. The image SHALL use the list `avatar_url` when present, with `referrerPolicy` `no-referrer`. When `avatar_url` is missing or the image errors, the row SHALL show a deterministic initials (or equivalent) fallback that does not reserve a blank hole. The portrait MUST be decorative (`alt` empty, `aria-hidden` on the image) so the name button remains the accessible control.

#### Scenario: Cached face in the table
- **WHEN** a list row includes `avatar_url` `/overlay/assets/asset_ab12cd.png`
- **THEN** the Viewer cell shows that image beside the name

#### Scenario: Broken image fallback
- **WHEN** the portrait URL fails to load
- **THEN** the row shows the initials fallback and keeps the name button usable

### Requirement: Viewer card manages custom portrait and ranking visibility
The viewer card SHALL show the resolved portrait, a file control to upload a custom portrait, a control to clear it when one is stored, and a checkbox (or equivalent) to hide the viewer from the leaderboard. Upload SHALL call `POST /api/viewers/avatar/upload`. Clear SHALL call `POST /api/viewers/avatar/clear`. Hide SHALL persist through `POST /api/viewers/update` with `leaderboard_hidden`. Existing display-name and merge controls remain. Upload errors SHALL surface on the card without leaving the inspector.

#### Scenario: Upload from the card
- **WHEN** the operator chooses a PNG on a known viewer and the upload succeeds
- **THEN** the card and table show the new portrait without a full page reload

#### Scenario: Hide from leaderboard
- **WHEN** the operator checks hide-from-leaderboard and the save succeeds
- **THEN** Live and OBS leaderboards omit that viewer while the Audience row remains

### Requirement: Settings can disable custom portraits
Settings SHALL offer a boolean control for `custom_avatars_enabled`, saved through `POST /api/config/update`. When the flag is false, Audience, overlay, alerts, and leaderboard SHALL ignore stored custom files and use cache or last-seen remote URLs. The control MUST be labeled so the operator understands it disables custom portraits, not platform cache.

#### Scenario: Disable custom
- **WHEN** the operator turns custom portraits off and saves
- **THEN** a viewer with both custom and cached files is shown with the cached platform portrait

### Requirement: Studio leaderboard inspector edits title and rank cap
When the selected Studio surface is leaderboard, Essentials SHALL expose sizing as Automatic or Fixed, title as From theme, Custom, or Hidden, and whether message count is shown. Custom title input SHALL appear only when Custom is selected. Fixed font size and `max_entries` (integer 1–20, default 5) SHALL remain reachable in All settings; `max_entries` MUST be labelled as a maximum because source height may show fewer complete rows. All fields SHALL update the existing draft preview and persist only through Publish. Live Messages, dock, and overlay chat SHALL remain unchanged.

#### Scenario: Automatic sizing preview
- **WHEN** the operator selects Automatic and resizes the leaderboard preview
- **THEN** the preview scales the composition from width and changes the number of complete rows from height without publishing

#### Scenario: Custom themed title
- **WHEN** the operator selects Custom, enters `Топ эфира`, and publishes
- **THEN** the preview and live leaderboard use that text in the selected theme's title slot

#### Scenario: Set overlay heading
- **WHEN** the operator selects Custom, types `Топ эфира`, and publishes
- **THEN** the Studio preview and `/overlay/leaderboard` show that text in the same theme-owned title slot

#### Scenario: Hide secondary metric
- **WHEN** the operator leaves message count disabled
- **THEN** the preview shows XP-first rows without message counts

#### Scenario: Maximum rank cap
- **WHEN** max entries is 5 and the preview has room for eight rows
- **THEN** no more than five rows are shown

#### Scenario: Cap at three
- **WHEN** the operator sets max entries to 3 and publishes
- **THEN** the preview and live ranking show at most three complete rows

#### Scenario: Fixed compatibility controls
- **WHEN** the operator selects Fixed in All settings
- **THEN** a labelled 12–48 px field is available with inline validation and is associated with its error text

### Requirement: Settings configure global leaderboard visibility
Settings SHALL expose policy, display duration, cooldown, dirty interval, award trigger, and meaningful rank-change trigger as one global leaderboard behavior section. The UI SHALL explain that the policy applies to every production leaderboard source and is independent from Studio appearance presets. Trigger controls that cannot affect the selected policy MAY be disabled but MUST retain their saved values. Saving SHALL use the existing config update and field-error behavior.

#### Scenario: Choose automatic behavior
- **WHEN** the operator selects Automatic, enables award and rank-change triggers, and saves
- **THEN** public config and runtime policy update without publishing a Studio appearance draft

#### Scenario: Choose on request
- **WHEN** the operator selects On request
- **THEN** the UI explains that dock actions and configured viewer commands may show the board while automatic triggers do not

### Requirement: Message dock provides compact leaderboard controls
`/dock/messages` SHALL retain the message log and add a small pinned operator toolbar above its scrollable message body. The toolbar SHALL show current policy/state and a live countdown for timed state. Under `always`, it SHALL expose one labelled visibility switch whose on state clears the manual hidden override and whose off state hides the board. Under `automatic` and `on_request`, it SHALL expose Show for the configured duration, a pressed-state Pin toggle, and Hide; Show SHALL be disabled while pinned, turning Pin off SHALL Resume policy behavior, and Hide SHALL remain available while pinned. No standalone Auto or Resume control SHALL be shown. The toolbar SHALL also expose the existing active-preset selection using `POST /api/overlay/activate`. It MUST remain unthemed, keyboard usable, localized in English and Russian, and usable at narrow dock widths without covering the last message.

#### Scenario: Timed state in dock
- **WHEN** the board is visible for another 12 seconds
- **THEN** the dock status announces timed visibility and updates an accessible countdown without moving message scroll position

#### Scenario: Toggle pin
- **WHEN** the operator pins the board and later turns the Pin toggle off
- **THEN** the dock sends Pin then Resume, reports progress in context, and follows authoritative responses or WebSocket frames

#### Scenario: Always policy switch
- **WHEN** policy is `always` and the operator turns off the labelled visibility switch
- **THEN** the board remains hidden until the operator turns the same switch on or the process restarts

#### Scenario: Hide stays available while pinned
- **WHEN** the board is pinned under `automatic` or `on_request`
- **THEN** Show is disabled, Pin is announced as pressed, and Hide remains available as the direct hide action

#### Scenario: Failed control
- **WHEN** a dock visibility request fails
- **THEN** controls leave the prior authoritative state visible and offer a localized retry-safe error

#### Scenario: Narrow dock
- **WHEN** the dock is 300 CSS pixels wide
- **THEN** controls wrap or compact without horizontal scrolling and icon-only variants have hover/focus tooltips and accessible names

### Requirement: Command editor supports like and buff actions
The Interactive command editor SHALL let the operator choose Alert, Show leaderboard, Like, or Buff. Like SHALL keep trigger, aliases, enabled, and cooldown, require an award-type selector (`award_id`), and hide splash presentation fields. Buff SHALL keep trigger, aliases, enabled, and cooldown, require a positive `points` field, and hide splash presentation fields. The catalog list MAY show the action as secondary text.

#### Scenario: Create like command in Interactive
- **WHEN** the operator chooses Like, selects award `viewer_like`, and saves trigger `like`
- **THEN** the catalog row is distinguishable as Like and `!like` matches after save

#### Scenario: Create buff command in Interactive
- **WHEN** the operator chooses Buff, sets points 5, and saves trigger `buff`
- **THEN** the catalog row is distinguishable as Buff and `!buff` matches after save

### Requirement: Settings expose buff caps
Settings SHALL offer integer controls for `buffs_per_award_per_viewer` (default 1) and `buff_max_unique_viewers` (default 5), saved through `POST /api/config/update`, with localized copy that these caps apply per operator award. Values MUST be integers ≥ 0. The dock MUST NOT edit these fields.

#### Scenario: Save caps
- **WHEN** the operator sets unique buffers to 8 and saves
- **THEN** `POST /api/config/update` persists `buff_max_unique_viewers` 8

### Requirement: Level editor exposes social quotas
The Audience level editor SHALL show `like_quota` and `buff_quota` beside existing level fields, validate 0–100, and save through the existing level update action. The list MAY show quotas as secondary text.

#### Scenario: Edit veteran quotas
- **WHEN** the operator sets veteran `buff_quota` to 6 and saves
- **THEN** later buffs from a veteran viewer use quota 6

### Requirement: Command editor supports leaderboard actions
The Interactive command editor SHALL let the operator choose Alert or Show leaderboard. Alert SHALL retain all current splash, media, sound, and duration fields. Show leaderboard SHALL keep trigger, aliases, enabled, and per-viewer cooldown controls, hide irrelevant alert presentation fields, and explain that the command shows the board for its configured global display duration. No leaderboard command SHALL be created automatically.

#### Scenario: Create leaderboard command
- **WHEN** the operator creates enabled trigger `leaderboard` with action Show leaderboard and a 180-second cooldown
- **THEN** the saved catalog row is distinguishable from alert commands and `!leaderboard` can request the board

#### Scenario: Switch action without losing clarity
- **WHEN** the operator changes an alert command to Show leaderboard
- **THEN** irrelevant fields are no longer required, aliases remain editable, and the visible form describes the new effect before save

### Requirement: Command editor manages aliases
The Interactive command editor SHALL let the operator view and edit aliases for the selected command. Aliases SHALL use a dedicated labeled field (not mixed into the canonical trigger input), accept slug tokens without a leading `!`, and show field errors adjacent to that control on uniqueness or slug failures. Save MUST send the complete `aliases` list with create/update. The catalog list MAY show aliases as secondary text under the canonical `!trigger`. Overlay, dock, and Live Messages MUST NOT gain an aliases editor.

#### Scenario: Save alias
- **WHEN** the operator adds `heate` on command `heat` and saves
- **THEN** the editor redisplays `heate` after reload and `!heate` can fire `heat`

#### Scenario: Conflict shown on aliases
- **WHEN** the operator saves an alias that collides with another command
- **THEN** an accessible field error appears on the aliases control and unsaved input is preserved

#### Scenario: Leaderboard command aliases
- **WHEN** the operator edits a `show_leaderboard` command
- **THEN** the aliases field remains available with trigger, enabled, and cooldown

### Requirement: Audience includes a global reward-history view
Audience SHALL show a Journal tab immediately after Viewers and before the catalog-management tabs. The tab SHALL show a localized table of award time, viewer, reward name, and points in newest-first order. A labeled, searchable viewer choice SHALL filter the journal through the selected canonical viewer id, expose an explicit clear action that restores all viewers, and distinguish viewers whose display names match. Activating a viewer name in a journal entry SHALL apply the same filter. At narrow widths, the same semantic table SHALL present each entry as a stacked event row without horizontal scrolling while retaining its accessible column headings. It SHALL load fresh data when opened and provide explicit Refresh, loading, empty, error with Retry, and Load more states. Load more MUST append older entries without removing already rendered rows.

#### Scenario: Open Journal
- **WHEN** the operator opens the Audience Journal tab
- **THEN** the newest award entries appear with localized timestamps and signed XP values

#### Scenario: Filter Journal by viewer
- **WHEN** the operator selects a viewer from the searchable choice or activates that viewer's name in an entry
- **THEN** the journal reloads with only that canonical viewer's awards and identifies the active filter

#### Scenario: Clear viewer filter
- **WHEN** the operator clears an active viewer filter
- **THEN** the journal reloads the newest awards across all viewers

#### Scenario: No awards yet
- **WHEN** the history endpoint returns no entries
- **THEN** the tab shows a localized empty state and does not show Load more

#### Scenario: Load fails
- **WHEN** the history request fails
- **THEN** the tab keeps the existing console usable and offers a localized Retry action

#### Scenario: Load more
- **WHEN** the current response has `next_cursor` and the operator activates Load more
- **THEN** older entries are appended and the control reflects its busy state accessibly

### Requirement: Viewer card shows participating streams
The existing wide Audience inspector and compact viewer sheet SHALL show a localized lifetime streams statistic from `session_count` with the viewer's other summary statistics. The value MUST NOT depend on the Audience period filter. Loading or failing to load reward history MUST NOT hide this statistic.

#### Scenario: Open a viewer who chatted in three streams
- **WHEN** the operator opens a viewer whose `session_count` is 3
- **THEN** the card shows 3 streams

#### Scenario: Period change does not rewrite the card streams row
- **WHEN** the operator changes the Audience period while a viewer card is open
- **THEN** the streams statistic remains the same

### Requirement: Viewer detail includes that viewer's reward history
The existing wide Audience inspector and compact viewer sheet SHALL include a Reward history section scoped to the selected canonical viewer immediately after the viewer's summary statistics and before profile-management controls. On wide screens, the inspector SHALL grow beyond its compact width so the history and controls use the available space. Reward entries SHALL use a stacked, wrapping layout without horizontal scrolling and show a bounded first page of the newest entries with cursor pagination. Loading or failing to load history MUST NOT hide the viewer's existing profile, statistics, identities, portrait, or merge controls. Changing or closing the selected viewer MUST prevent a late response from rendering under the wrong viewer.

#### Scenario: Open rewarded viewer
- **WHEN** the operator opens a viewer who has received awards
- **THEN** the viewer detail shows only that viewer's newest reward entries

#### Scenario: Viewer has no awards
- **WHEN** the selected viewer has no award history
- **THEN** the rest of the viewer detail remains available and the history section shows a localized empty state

#### Scenario: Selection changes during load
- **WHEN** the operator selects Bob before Alice's history request completes
- **THEN** Alice's late response is discarded or cancelled and MUST NOT appear in Bob's detail

### Requirement: Reward history remains operator-only
The Journal tab and viewer-detail history SHALL appear only in the admin console. The messages dock and OBS overlay pages MUST NOT gain history controls, history payloads, or a new history WebSocket event.

#### Scenario: Open messages dock
- **WHEN** the operator opens `/dock/messages`
- **THEN** the dock remains a messages-only log without reward history

### Requirement: Live provides a viewer contracts workspace
Live SHALL include a localized Viewer rewards view. With no active contract it SHALL show labeled title and objective fields, an existing-reward selector that exposes reward name and XP, and an Announce action. With an active contract it SHALL show the snapshotted title, objective, reward, and announcement time plus actions to announce again, award a winner, or close without result. Loading, empty-catalog, validation, conflict, persistence-error, and retry states MUST be explicit and MUST NOT discard entered draft text after a failed open.

#### Scenario: Draft and announce
- **WHEN** the operator enters valid contract text, selects an award, and activates Announce
- **THEN** the active contract replaces the draft only after the server confirms it was persisted

#### Scenario: Reward catalog is empty
- **WHEN** no award types exist
- **THEN** Announce is unavailable and the UI explains that an award must first be created in Audience

#### Scenario: Another client opened a contract
- **WHEN** opening the draft returns HTTP 409
- **THEN** the view reloads current state, preserves the draft locally, and explains the conflict

### Requirement: Winner selection is deliberate and accessible
Award winner SHALL open a labeled searchable canonical-viewer picker using current Audience data and distinguish duplicate display names with platform context. Activating a result SHALL visibly mark that option and name the selected viewer; continuing SHALL stay unavailable until a viewer is selected. The final award action and close-without-result action MUST each require confirmation naming the contract and consequence. Focus SHALL move into the confirmation surface and return to the invoking control on cancellation. Success SHALL clear the active view; failure SHALL keep it and allow retry.

#### Scenario: Award a duplicate display name
- **WHEN** two viewers share a display name and the operator searches for that name
- **THEN** both options remain distinguishable and the selected canonical `viewer_id` is submitted

#### Scenario: Select a winner
- **WHEN** the operator activates a viewer result in the picker
- **THEN** that result is marked selected and the picker names that viewer
- **AND** the continue action becomes available

#### Scenario: Cancel settlement
- **WHEN** the operator cancels winner or no-result confirmation
- **THEN** the active contract remains unchanged and focus returns to the action that opened confirmation

#### Scenario: Settlement conflict
- **WHEN** settlement returns HTTP 409 because another client already closed the contract
- **THEN** the UI reloads the current state and does not claim that a second reward was granted

### Requirement: The messages dock controls active contract presentation
The OBS messages dock SHALL present the ordinary Show for N seconds, Pin/Resume, and Hide actions as icon-only buttons with localized accessible names and hover/focus tooltips, while retaining the always-policy switch. While a contract is active, the dock SHALL place those visibility actions, a visually separate two-value icon switcher for Viewer reward objective or Leaderboard content, and an icon-only Repeat announcement action in one non-wrapping horizontal row. Show for N seconds, Pin, Resume, Hide, automatic visibility changes, and timed expiry SHALL affect only the shared surface visibility and MUST preserve the selected content. The mode switcher SHALL affect only content and MUST preserve the current visibility state. Every contract control MUST have a localized accessible name, hover/focus tooltip, busy state, and pressed state where applicable. The dock MUST NOT add a second visibility control, contract drafting, winner-selection, editing, or close controls, and contract alert frames MUST NOT become chat rows.

#### Scenario: Contract becomes active while dock is open
- **WHEN** the dock receives the authoritative active-contract presentation state
- **THEN** it shows the contract presentation controls without adding a chat row

#### Scenario: Operator switches to ranking
- **WHEN** the operator activates the ranking icon while a contract is active
- **THEN** the shared Browser Source selects the current leaderboard without changing visibility and the ranking control exposes its pressed state

#### Scenario: Operator controls the selected surface
- **WHEN** the operator uses Show for N seconds, Pin, or Hide while either content mode is selected
- **THEN** the existing visibility behavior applies to that selected content and the content mode does not change

#### Scenario: Contract ends
- **WHEN** the active contract is awarded or closed without result
- **THEN** contract controls disappear and ordinary leaderboard controls and visibility policy resume unchanged

### Requirement: Audience contains a dedicated Greetings catalog
Audience SHALL add a `Greetings` tab between `Progression` and `Awards`. Its desktop layout MUST reuse the catalog list/editor pattern: a left list containing fixed `New viewer` and `Returning viewer` rows and a right editor for the selected definition. Rows MUST show name, trigger summary, and enabled state. The catalog MUST NOT expose Create or Delete actions.

#### Scenario: Open Greetings
- **WHEN** the operator activates Audience → Greetings
- **THEN** both fixed definitions are listed and selecting one opens its editor

#### Scenario: Narrow viewport
- **WHEN** the Greetings tab is used at the admin's narrow-layout breakpoint
- **THEN** the selected editor is reachable without horizontal scrolling and its final fields are not covered by actions

### Requirement: Greeting editor mirrors alert-command presentation controls
The editor SHALL expose a visible Enabled control, read-only trigger explanation, splash template and preview, applicable variable chips, built-in sound, uploaded image and sound controls, volume, layout, image fit, image size, and duration. It MUST omit trigger, command action, cooldown, Create, and Delete controls. Save MUST disable while in flight, show field errors adjacent to invalid controls, focus the first invalid field, and preserve unsaved input after a recoverable failure.

#### Scenario: Edit returning greeting
- **WHEN** the operator changes the returning-viewer template and media and saves valid values
- **THEN** the saved definition is reflected in the list and future qualifying greetings

#### Scenario: Invalid duration
- **WHEN** the operator submits an invalid duration
- **THEN** the editor keeps their other values, announces the duration error, and focuses that field

### Requirement: Template variables are discoverable and bounded
Greeting templates SHALL offer insert controls for `{viewer}`, `{streamer}`, and `{message}` and MUST NOT offer `{points}`. Each variable control MUST have a localized accessible name and hover/focus explanation. Preview text MUST use safe text rendering and representative values.

#### Scenario: Keyboard variable insertion
- **WHEN** a keyboard user activates the `{viewer}` insert control
- **THEN** `{viewer}` is inserted at the current template selection and its purpose is available without pointer hover

### Requirement: Unsaved admin drafts use an application confirmation dialog
The admin SHALL use its shared, styled `<dialog>` confirmation rather than a native browser confirmation for every action that discards unsaved changes. The Greeting catalog and editable Settings sections MUST use this dialog. It SHALL explain that the current draft will be lost, offer a safe cancel action and an explicit discard action, restore focus to the initiating control after cancel, and prevent the discarded navigation or reset when canceled.

#### Scenario: Keep greeting draft
- **WHEN** the operator edits a greeting and selects another greeting, then chooses to keep editing
- **THEN** the application dialog closes, focus returns to the selected catalog row, and the current greeting draft remains unchanged

#### Scenario: Discard Settings section draft
- **WHEN** the operator edits a Settings section and changes section or chooses Reset, then confirms discard
- **THEN** the application dialog closes and the selected section or baseline reset proceeds without a native browser dialog

### Requirement: Test uses the isolated alert test audience
The editor SHALL provide a visibly labelled Test action that uses the current unsaved form values and representative viewer data. Test MUST target only the dedicated overlay-debug alert audience, MUST NOT broadcast to production `/ws`, consume greeting eligibility, update settings, or write interaction history, and SHALL report whether any test receiver accepted the frame.

#### Scenario: Test unsaved greeting
- **WHEN** the operator changes the template without saving and activates Test while a Studio alert test receiver is connected
- **THEN** that receiver displays the draft greeting and production alert clients receive nothing

#### Scenario: No test receiver
- **WHEN** Test completes with no overlay-debug alert receiver
- **THEN** the editor explains how to open the Studio alert test preview without treating the greeting as delivered

### Requirement: Viewer detail can suppress automatic greetings
The Audience viewer inspector SHALL expose `Exclude from automatic greetings` beside the existing leaderboard visibility preference, with persistent helper text explaining that it affects both greeting types. Saving the control MUST update that canonical viewer and MUST NOT trigger a greeting immediately when exclusion is removed.

#### Scenario: Exclude a bot
- **WHEN** the operator enables greeting exclusion for a viewer
- **THEN** the saved state remains visible after reopening the viewer and future qualifying messages are silent

### Requirement: Audience provides a dedicated progression workspace
Audience SHALL expose top-level tabs in the order Viewers, Archive, Journal, Progression, Greetings, and Awards. Progression SHALL contain Achievements, Levels, and Unlock alerts sections. The tab strip MUST scroll horizontally at constrained widths and bring the selected tab into view without wrapping or clipping its accessible label. Archive MUST NOT reuse the Journal tab or the Viewers Streams column.

#### Scenario: Open progression after greetings shipped
- **WHEN** the operator opens Audience and selects Progression
- **THEN** the existing Greetings tab remains available and the progression sections load without leaving Audience

#### Scenario: Narrow window
- **WHEN** all seven Audience tabs do not fit the available width
- **THEN** the strip scrolls horizontally and keyboard focus plus selected state remain visible

#### Scenario: Open archive without Recap
- **WHEN** the operator opens Audience and selects Archive
- **THEN** the session list loads in Audience without opening the Recap dialog
- **AND** Journal remains a separate award-history tab

### Requirement: Progression uses a focused catalog workspace
Progression SHALL offer a labelled Levels/Achievements switch and show one catalog with a list and selected-item editor, consistent with Commands and Greetings. List rows SHALL summarize level XP thresholds or achievement conditions and enabled state. Search and achievement filters SHALL remain available. Editor actions and feedback SHALL be visible near the edited object. At narrow widths the workspace SHALL show a list or editor with an explicit return action.

#### Scenario: Switch catalogs
- **WHEN** the operator switches between Levels and Achievements
- **THEN** only that catalog and its editor are shown
- **AND** previous selections and achievement search/filter remain available during the visit

#### Scenario: Leave a dirty editor
- **WHEN** the operator selects another record, switches catalogs, returns to the list or navigates away with unsaved edits
- **THEN** the app asks before discarding those edits
- **AND** cancelling preserves the draft and current view

#### Scenario: Edit in a narrow or short window
- **WHEN** the operator selects a record in a narrow window
- **THEN** the editor replaces the list and offers a labelled return action
- **AND** fields remain reachable by scrolling and editor actions stay accessible

#### Scenario: Save or preview fails
- **WHEN** saving or previewing an item fails
- **THEN** the editor displays the failure near its actions and retains the draft
- **AND** field validation errors remain associated with their inputs

### Requirement: Progression alert settings are directly accessible
Progression SHALL expose a labelled Alerts button above its catalog. It SHALL open shared alert settings in a bounded dialog with a scrolling body and visible save/close actions. Dismissal with unsaved settings SHALL require confirmation, including Escape and backdrop dismissal. Reconciliation SHALL be presented separately from appearance settings with an explanation. Editors SHALL indicate when global alerts are disabled for their kind.

#### Scenario: Configure shared alerts
- **WHEN** the operator opens Alerts without scrolling through a catalog
- **THEN** the dialog offers existing global enablement, layout, sound, volume and duration controls
- **AND** saving uses the existing settings contract and reports the outcome inside the dialog

#### Scenario: Cancel closing unsaved settings
- **WHEN** the operator dismisses a dirty settings dialog and cancels discard confirmation
- **THEN** the dialog and its draft remain open

#### Scenario: Global alerts disabled
- **WHEN** the operator edits a level or achievement whose global alert switch is disabled
- **THEN** the editor explains why its individual announcement setting will not produce an alert

### Requirement: Audience Archive lists durable stream sessions
Audience Archive SHALL list bounded newest-first session summaries from the same session history as Recap History. Each row SHALL show the stored stream title when one was saved, started time, current or completed marker, captured marker when a recap exists, and viewer/message/XP totals. A session without a title SHALL remain identifiable by its start time. Further pages SHALL load only when the operator requests them. An empty history SHALL show an empty state. Header and tab chrome MUST remain visible while the list body scrolls at constrained desktop heights.

#### Scenario: Review recent streams
- **WHEN** the operator opens Audience Archive with more than one stored session
- **THEN** newest sessions appear first with totals and current/completed/captured markers
- **AND** the Recap dialog is not opened

#### Scenario: Paginate archive
- **WHEN** more sessions exist than the first page
- **THEN** Archive shows a control to load the next page and does not auto-fetch further pages

### Requirement: Audience Archive opens a session recap card
Selecting an archive row SHALL open that session's detail with aggregate totals, bounded ranking, eligible achievements, and recap-captured time when a snapshot exists. Sessions without a recap MUST remain reviewable from live aggregates. The card MUST NOT offer Show, Show all-time, or Hide recap. When a stored session snapshot is present, Archive SHALL offer the same Download image action used for a session recap in the Recap dialog. When no snapshot is present, Download MUST NOT appear. A Back control SHALL return to the list. Recap dialog History SHALL remain available from Live.

#### Scenario: Open a prior session without Recap
- **WHEN** the operator opens a completed session that has no recap snapshot from Audience Archive
- **THEN** available aggregate totals, ranking, and achievements render
- **AND** no Show on stream control appears
- **AND** Download image is hidden

#### Scenario: Download a captured session image
- **WHEN** the operator opens a session that has a stored recap snapshot from Audience Archive and chooses Download image
- **THEN** an opaque 16:9 PNG of that session presentation downloads
- **AND** overlay visibility does not change

#### Scenario: Short desktop window
- **WHEN** the session detail exceeds a roughly 700-pixel-high webview
- **THEN** the body scrolls while Archive tabs, Back, and close-adjacent chrome remain reachable

### Requirement: Achievement administration uses the catalog editor pattern
The Achievements section SHALL provide a searchable and filterable catalog list beside a detail editor. Rows SHALL summarize the condition and expose enabled, secret, and repeatable states. The editor SHALL group identity, condition, and behavior fields, show a readable condition preview, validate inline, and provide Save, Delete, and Test unlock actions. Changing a rule field MUST require confirmation that a new revision and silent reconciliation will be created. Test unlock MUST use only the isolated debug audience and MUST NOT save a dirty draft.

#### Scenario: Test a dirty achievement draft
- **WHEN** the operator edits an achievement presentation and chooses Test unlock
- **THEN** the draft is previewed on connected debug alert overlays without persistence or production broadcast

#### Scenario: Save a condition change
- **WHEN** the operator confirms changing the metric or target
- **THEN** the new revision is saved, reconciliation progress is reported, and the selected row remains active

### Requirement: Level administration preserves a valid ordered catalog
The Levels section SHALL use the same list-and-editor pattern, display rows automatically ordered by ascending XP threshold, and provide title, minimum all-time XP, announce, Save, Delete, and Test level-up controls. It MUST NOT provide drag reorder. The baseline row SHALL allow renaming but its threshold and delete action MUST be unavailable.

#### Scenario: Duplicate threshold
- **WHEN** the operator saves a second level with an existing `min_xp`
- **THEN** an inline threshold error is shown and the catalog remains unchanged

### Requirement: Unlock alert settings are shared and testable
The Unlock alerts section SHALL configure global achievement and level notification toggles plus shared layout, built-in sound or silence, volume, and duration. It SHALL provide separate isolated Test achievement and Test level-up actions. Per-achievement custom media MUST NOT be offered in this change.

#### Scenario: Preview level alert settings
- **WHEN** the operator changes sound and duration without saving and chooses Test level-up
- **THEN** the complete bounded draft is sent only to the debug overlay audience

### Requirement: Viewer surfaces summarize progression
Viewer directory rows SHALL show the current title as a compact badge or secondary line without adding a table column or sort mode. Viewer detail SHALL show the current title, an accessible progress bar toward the next level, unlocked achievements with repeat counts, non-secret in-progress achievements, and a `Do not show progression alerts for this viewer` control. Live progression frames SHALL refresh the affected visible row and card without a full reload.

#### Scenario: Maximum level
- **WHEN** a viewer is at the highest configured level
- **THEN** the card identifies that title and presents completion without inventing a next threshold

#### Scenario: Accessible progress
- **WHEN** a viewer has 720 of 1500 XP toward the next title
- **THEN** the progress indicator exposes the current value, maximum, and textual title context to assistive technology

### Requirement: Progression adds no permanent Live or dock surface
The Live workspace and `/dock/messages` MUST NOT gain a permanent progression panel, filter, or action. Existing live messages, leaderboard controls, and dock behavior SHALL remain available.

#### Scenario: Open messages dock
- **WHEN** the operator loads `/dock/messages` after progression is enabled
- **THEN** it remains a messages-only log and ignores progression frames

### Requirement: Live offers explicit recap controls
The Live workspace SHALL provide a keyboard-reachable Recap action separate from New stream. Activating it SHALL open a confirmation dialog that identifies the current session, explains that capture is permanent for that session, and states that showing recap will not reset counters. Confirm SHALL send the displayed `session_id`; cancel MUST make no request. While a recap is visible, Live SHALL expose Hide and Show again states without changing alert or leaderboard controls. Conflict and server failures MUST leave the current session and prior visibility unchanged and produce an accessible error.

#### Scenario: Confirm current recap
- **WHEN** the operator reviews the current summary and confirms Show recap
- **THEN** Live reports the recap visible and session counters remain available

#### Scenario: Cancel confirmation
- **WHEN** the operator dismisses the recap dialog
- **THEN** no snapshot or visibility mutation occurs and focus returns to the Recap action

#### Scenario: Stale session conflict
- **WHEN** confirmation fails because another window started a new session
- **THEN** the dialog explains that the session changed and refreshes current data without showing stale results

### Requirement: Live exposes compact session history
The recap dialog SHALL include Current stream and History views. History SHALL list bounded newest-first session summaries, show a stored stream title when one was saved, clearly distinguish current and captured sessions, load further pages explicitly, and open a session detail with the title when present, aggregates, bounded ranking, eligible achievements, and recap-captured time when present. Sessions without a recap MUST remain reviewable. Historical details MUST NOT offer an on-air replay action in this change. Header/footer controls SHALL remain visible and the dialog body MUST scroll at constrained desktop heights.

#### Scenario: Review a prior session
- **WHEN** the operator opens a prior session with no recap snapshot
- **THEN** available aggregate history renders and no Show on stream control appears

#### Scenario: Short desktop window
- **WHEN** the session detail exceeds a roughly 700-pixel-high webview
- **THEN** the body scrolls while close/back controls remain reachable

### Requirement: Studio previews and configures the recap surface
Studio SHALL list Recap as a fourth themed surface, render its isolated sample preview, and expose the recap backdrop opacity in the existing draft/publish workflow. Switching surfaces MUST preserve other draft values. Publishing SHALL update recap appearance without capturing or showing a production recap.

#### Scenario: Edit recap backdrop
- **WHEN** the operator changes recap opacity in Studio and publishes
- **THEN** `/overlay/recap` applies it through overlay settings while remaining hidden unless explicitly shown

### Requirement: OBS setup exposes the dedicated recap URL
Every existing OBS setup surface that lists production Browser Sources SHALL include `/overlay/recap`, a follow-active URL, a pinned-preset URL, copy/open actions, and guidance to size it to the full canvas and place it above ordinary stream sources. Existing chat, leaderboard, and alert URLs MUST remain unchanged.

#### Scenario: Copy pinned recap URL
- **WHEN** the operator chooses the pinned URL for preset `main`
- **THEN** the copied recap URL contains `/overlay/recap?preset=main`

### Requirement: Dock remains unchanged
`/dock/messages` SHALL remain a messages-only operator dock and MUST NOT gain recap history, recap controls, or recap rendering.

#### Scenario: Recap shown on stream
- **WHEN** a recap becomes visible
- **THEN** the message dock remains unchanged

### Requirement: Dedicated overlay test surfaces work without Studio test panel

Dedicated pages at `/overlay/test/chat`, `/overlay/test/leaderboard`, and `/overlay/test/alert` SHALL connect only to `/ws/overlay-debug` and MUST NOT subscribe to production `/ws`. The local actions `POST /api/overlay-debug/scenario/fire` and `POST /api/overlay-debug/session/reset` SHALL remain available with the typed validation defined in http-api. As of 2026-09-05 the Studio test-mode toggle, scenario panel, and in-Studio URL copy for debug scenarios are **not** present in admin markup; restoring them requires an explicit product decision under OQ-002. Operator documentation SHALL describe how to configure OBS Browser Sources on the dedicated test paths and invoke scenarios through the local API until Studio controls return.

#### Scenario: Test alert surface is fail-closed
- **WHEN** OBS loads `/overlay/test/alert` while production alert sources use `/overlay/alert`
- **THEN** the test source receives only debug-channel frames and appearance settings
- **AND** production sources receive no debug frames

#### Scenario: API scenario without Studio UI
- **WHEN** a client posts a valid scenario to `/api/overlay-debug/scenario/fire` with one connected debug socket
- **THEN** the response reports `delivered_clients` of one
- **AND** no product repository or config mutation occurs

### Requirement: Production OBS URL copy remains unchanged

Existing Studio and setup copy actions for production `/overlay`, `/overlay/leaderboard`, `/overlay/alert`, `/overlay/recap`, and `/dock/messages` MUST remain available and MUST NOT be replaced by test-only URLs in those primary controls.

#### Scenario: Production chat URL copy
- **WHEN** the operator copies the primary chat Browser Source URL from Studio setup
- **THEN** the URL uses `/overlay` or pinned `?preset=` forms
- **AND** does not use `/overlay/test/chat`

### Requirement: Recap dialog switches session and all-time windows
The Recap dialog Current stream view SHALL offer a keyboard-reachable window switch between session recap and all-time status. Choosing session SHALL use the existing Show recap confirmation and capture rules. Choosing all-time SHALL show all-time on `/overlay/recap` without a capture confirmation and MUST NOT claim that a snapshot was stored. While recap is visible, switching windows MUST NOT start a new stream. History view MUST NOT gain an on-air all-time replay action.

#### Scenario: Show all-time from an uncaptured session
- **WHEN** Current stream has no snapshot and the operator selects all-time and shows it
- **THEN** overlay becomes visible with all-time status
- **AND** the dialog still reports that this session has no stored recap

#### Scenario: Capture confirmation is session-only
- **WHEN** the operator shows the session window for the first time
- **THEN** the existing permanence confirmation still appears
- **AND** showing all-time does not open that confirmation

### Requirement: Recap dialog can download an opaque share image
The Recap dialog SHALL provide a **Download image** action for the window currently selected in that dialog. The action SHALL encode a 16:9 PNG with an opaque background from the selected presentation data (session snapshot when session is selected and stored; live all-time presentation when all-time is selected). It MUST NOT capture the transparent OBS recap source. The file SHALL download locally. Failure MUST leave recap visibility and stored snapshots unchanged and produce an accessible error. `/dock/messages` MUST NOT gain download or recap-window controls.

#### Scenario: Download session card after capture
- **WHEN** a session snapshot exists, the dialog window is session, and the operator downloads the image
- **THEN** a PNG file is saved
- **AND** every pixel of the card background is opaque

#### Scenario: Download all-time without capture
- **WHEN** no session snapshot exists, the dialog window is all-time, and the operator downloads the image
- **THEN** a PNG file is saved from current all-time totals and ranking
- **AND** no `stream_recaps` row is created

#### Scenario: Download unavailable for session before capture
- **WHEN** the dialog window is session and no snapshot is stored
- **THEN** Download image is unavailable or explains that the session recap has not been captured
- **AND** all-time download remains available

### Requirement: Admin replacement preserves operator state and compatibility
The admin SHALL preserve existing workspace links, local preferences, independent draft ownership, and all implemented workflows during the frontend replacement.

#### Scenario: Unrelated server update arrives during editing
- **WHEN** Settings or Studio has an unsaved draft and unrelated server state changes
- **THEN** the draft remains intact and saving merges only its owned settings

#### Scenario: Existing link opens after upgrade
- **WHEN** an operator opens an existing admin workspace or settings hash link
- **THEN** the corresponding workspace remains reachable with browser history support

#### Scenario: Repeated workspace navigation
- **WHEN** the operator repeatedly changes workspaces while live events arrive
- **THEN** messages and mutations are not duplicated and inactive subscriptions are cleaned up

### Requirement: Contextual settings save feedback
Settings SHALL localize transport failure recovery and associate save feedback with the originating section.

#### Scenario: Offline save and recovery
- **WHEN** a save fails because transport is unavailable
- **THEN** the draft remains and the operator sees localized guidance to check the running application and retry
- **AND** API field validation remains associated with its controls

#### Scenario: Section navigation after saving
- **WHEN** the operator navigates to a different settings section after a save
- **THEN** that section does not show the other section's confirmation

### Requirement: Empty chat guides first platform setup
An empty Live chat SHALL offer platform setup only when configuration is loaded, all connectors are disabled and the message resource has neither an active load nor error.

#### Scenario: Disabled initial configuration
- **WHEN** the empty chat has all platform connectors disabled
- **THEN** the operator can navigate directly to Platforms with a localized setup link

#### Scenario: Connected waiting state
- **WHEN** at least one platform connector is enabled
- **THEN** an empty chat retains its normal waiting message without a setup prompt

### Requirement: Viewer directory bounds rendered rows
The viewer directory SHALL show at most 50 data rows per page, retain global sorting and search across the fetched result, and expose localized range and previous/next controls.

#### Scenario: Search and paging with a large audience
- **WHEN** the result contains more than 50 viewers
- **THEN** the operator can reach every viewer through pages while no page mounts more than 50 rows
- **AND** search, sort and period changes return to page one, and shrinking results cannot leave an invalid empty page

#### Scenario: Inspector interaction
- **WHEN** the operator uses paging with a viewer inspector open
- **THEN** dirty edits remain guarded and closing the inspector can restore focus to its originating row

### Requirement: Achievement subjects use catalog labels
Achievement editing SHALL offer awards by name and commands by trigger while preserving their existing identifiers in API payloads.

#### Scenario: Named selection
- **WHEN** the operator edits an award-count or command-count rule
- **THEN** the subject is selected from the corresponding catalog and the condition uses its readable label

#### Scenario: Missing subject or failed catalog load
- **WHEN** a stored subject no longer exists or its catalog cannot load
- **THEN** its ID is retained with an explicit unavailable/loading explanation rather than silently replaced
- **AND** catalog failure offers retry

### Requirement: Audited Russian copy matches navigation
Russian diagnostics and hints SHALL use translated headings and actual localized navigation labels and explain activity eligibility without unexplained English jargon.

#### Scenario: Russian settings copy
- **WHEN** the operator reads diagnostics, proxy or activity settings in Russian
- **THEN** no raw runtime translation key, English Network tab name or unexplained eligible term appears


### Requirement: Live Events navigation
Live SHALL provide an Events tab beside Messages using the existing keyboard-accessible tab navigation. Events SHALL follow the live-events capability, including current-session filtering, durable reads and stable history browsing. The existing OBS dock MUST retain its messages view without a new mode or route.

#### Scenario: Switch between chat and events
- **WHEN** the operator opens Events and returns to Messages
- **THEN** the event journal appears separately and does not insert event rows into chat

### Requirement: Automatic desktop message notification audio
The desktop application SHALL prepare enabled message notification audio without requiring an initial click or Test action. It SHALL preserve existing presets, volume and enabled settings, use one playback destination per admin document, and never replay historical or missed notifications after activation. Browser-only admin SHALL retain browser-policy-dependent playback and interaction recovery.

#### Scenario: Cold desktop start
- **WHEN** the desktop application has loaded the admin and audio is ready, and a new message arrives with message sound enabled
- **THEN** its configured notification plays without prior operator interaction

#### Scenario: Quiet settings and missed notifications
- **WHEN** message sound is disabled, volume is zero, or a notification arrives before audio is ready
- **THEN** no notification plays
- **AND** later activation does not replay that notification

#### Scenario: Desktop audio trust boundary
- **WHEN** another origin, a preview frame, or a malformed request asks the shell to play a tone
- **THEN** the shell rejects the request without playback or arbitrary script execution

#### Scenario: Browser and Test compatibility
- **WHEN** the operator tests a selected preset or opens admin in a standalone browser
- **THEN** Test preserves the selected tone and volume and browser audio retains user-interaction recovery

### Requirement: Interactive workspace and OBS decision queue
Operators SHALL manage viewer speech, characters, commands and the review queue from Interactive. Settings SHALL contain the LLM and TTS provider connections. Existing links to experimental settings, Audience Commands and Interactive Commands SHALL open the corresponding Interactive page.

#### Scenario: Commands use the available workspace width
- **WHEN** the operator opens either Commands tab
- **THEN** the outer Commands panel uses the available width without reserving a scrollbar gutter
- **AND** scrolling is handled by the active content inside that panel

#### Scenario: Review from OBS
- **WHEN** an actionable message has scrolled out of the OBS messages dock
- **THEN** the queue button opens the operator queue in the same dock and an operator can inspect, approve, reject, cancel, explicitly retry or resume as applicable
- **AND** actions use the same revision and state as the admin queue

### Requirement: Character browsing is separate from editing
Interactive Characters SHALL open a searchable gallery with portrait, name, role, command bindings and missing-setup hints. Selecting a card SHALL open a read-only detail view with local preview and collapsible summaries. Editing SHALL be explicit, with basic fields initially open and behavior, image variants and technical identifiers disclosed separately. Existing fields, uploads, deletion constraints and section-scoped saves MUST remain available.

#### Scenario: Gallery spacing follows the scroll area
- **WHEN** the operator browses or filters the character gallery
- **THEN** the header, search and cards have equal side insets within the gallery's usable width whether the scrollbar is visible or hidden
- **AND** overflowing content remains scrollable

#### Scenario: Inspect and edit
- **WHEN** an operator selects a gallery card and chooses Configure
- **THEN** the selected character enters editing and the remaining characters remain unchanged
- **AND** saving returns to details while cancellation discards the draft only after a dirty confirmation

#### Scenario: Accessible recovery
- **WHEN** validation fails in a collapsed editor section
- **THEN** the section opens and an associated error or error summary receives focus
- **AND** keyboard navigation, focus return, narrow layout and reachable save actions are preserved

#### Scenario: Local preview and OBS isolation
- **WHEN** the operator confirms a paid test of a saved character
- **THEN** the detail shows loading, a verified reply or moderation result, selected artwork and locally playable audio, or an actionable error
- **AND** no live alert or review item appears in the existing OBS messages dock or overlay
- **AND** existing live review context and approve/reject/cancel recovery remain unchanged
