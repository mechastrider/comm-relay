# HTTP API

## Purpose

Exposes a localhost JSON API and static pages using POST-action mutations, snake_case fields, and admin-safe error bodies.

## Requirements

### Requirement: Mutations use POST-action routes
API mutations SHALL use `POST /api/<resource>/<action>` with identifiers in the JSON body or multipart form. The API MUST NOT use `PUT`, `DELETE`, or `PATCH`, and MUST NOT put `{id}` path parameters under `/api/`.

#### Scenario: Config save
- **WHEN** the admin saves settings
- **THEN** the client calls `POST /api/config/update`

#### Scenario: Message delete
- **WHEN** the operator deletes a chat line
- **THEN** the client calls `POST /api/messages/delete` with `platform` and `id` in the JSON body

#### Scenario: Viewer merge
- **WHEN** the operator merges two viewers
- **THEN** the client calls `POST /api/viewers/merge` with `from_id` and `into_id` in the JSON body

#### Scenario: New stream session
- **WHEN** the operator starts a new stream
- **THEN** the client calls `POST /api/sessions/start`

#### Scenario: Create command
- **WHEN** the operator saves a new chat command
- **THEN** the client calls `POST /api/commands/create`

#### Scenario: Grant award
- **WHEN** the operator rewards a viewer from a message
- **THEN** the client calls `POST /api/awards/grant` with `platform`, `user_id`, and `award_id` in the JSON body

#### Scenario: Custom portrait upload
- **WHEN** the operator attaches a custom portrait on a viewer card
- **THEN** the client calls `POST /api/viewers/avatar/upload` with multipart `id` and `file`

#### Scenario: Clear custom portrait
- **WHEN** the operator removes a custom portrait
- **THEN** the client calls `POST /api/viewers/avatar/clear` with JSON `id`

### Requirement: Reads, health, static, WebSocket, and OAuth callbacks may use GET
The server SHALL retain GET access for the UI, overlays, shared assets, health checks, WebSocket upgrade, read APIs and YouTube OAuth.

#### Scenario: Read endpoints
- **WHEN** a client requests a read-only resource or starts a platform flow
- **THEN** The following GET routes SHALL remain available:
  - `/`, `/overlay`, `/overlay/leaderboard`, `/overlay/alert`, `/overlay/recap`, `/dock/messages`, `/shared/`,
  - `/health`, `/ws`, `/api/config`, `/api/status`, `/api/diagnostics`,
  - `/api/messages/recent`, `/api/viewers`, `/api/viewers/get`, `/api/sessions`, `/api/sessions/get`, `/api/sessions/title-suggestion`,
  - `/api/stream-recaps/current`, `/api/leaderboard`, `/api/commands`, `/api/awards`, `/api/reward-history`,
  - `/overlay/assets/{filename}`, `/oauth/youtube/start`, and `/oauth/youtube/callback`.

#### Scenario: Status poll
- **WHEN** the admin polls connector state
- **THEN** it uses `GET /api/status`

#### Scenario: Leaderboard snapshot
- **WHEN** the leaderboard page loads
- **THEN** it uses `GET /api/leaderboard` with a `period` query

#### Scenario: List commands
- **WHEN** the Audience commands view loads
- **THEN** it uses `GET /api/commands`

#### Scenario: Read reward history
- **WHEN** the Audience History tab or a viewer detail loads award history
- **THEN** it uses `GET /api/reward-history` with query parameters rather than an id path segment

#### Scenario: Alert page
- **WHEN** OBS loads the banners Browser Source
- **THEN** it uses `GET /overlay/alert`

#### Scenario: Retired overlay sources
- **WHEN** a client requests a retired `/overlay/test/*` page or `/ws/overlay-debug`
- **THEN** the server MUST return 404 without falling back to an on-air source

### Requirement: JSON uses snake_case
Request and response objects SHALL use snake_case field names (`server_port`, `display_name`, `avatar_url`, `max_messages`).

#### Scenario: Public config
- **WHEN** a client reads `GET /api/config`
- **THEN** overlay limits appear as `max_messages` and `message_ttl_seconds`

### Requirement: Errors are UI-safe JSON
Generic failures SHALL return `{"error":"<short message>"}`. Config validation failures SHALL return HTTP 400 with `error` plus a `fields` map of form keys to messages. Unexpected internal errors SHALL return HTTP 500 without leaking secrets.

#### Scenario: Invalid JSON body
- **WHEN** `POST /api/config/update` receives malformed JSON
- **THEN** the response is 400 with `{"error":"invalid JSON"}`

#### Scenario: Field validation
- **WHEN** `POST /api/config/update` fails overlay font-size bounds
- **THEN** the response is 400 and `fields` includes `overlay_font_size_px`

### Requirement: Overlay assets upload is bounded and type-checked
`POST /api/overlay/assets/upload` SHALL accept a multipart `file` and optional form field `kind` of `panel` (default), `alert_image`, `alert_sound`, or `viewer_avatar`. Panel uploads SHALL keep the existing 512 KiB limit, reject HEIC/AVIF and unsafe SVG, and return `{"filename":"<stored name>"}` on success.

#### Scenario: Upload validation
- **WHEN** a client submits an overlay asset
- **THEN** `kind` `alert_image` SHALL accept static PNG, JPEG, or WebP up to 4 MiB, reject SVG, GIF, HEIC/AVIF, and animated WebP, and reject images whose decoded pixel count exceeds 16 megapixels or whose longest side exceeds 4096 px.
- **AND** `kind` `alert_sound` SHALL accept MP3 or WAV up to 5 MiB whose decoded duration is 1–15 seconds, reject other types, and reject looping metadata as a reason to fail closed if duration cannot be determined.
- **AND** `kind` `viewer_avatar` SHALL accept static PNG, JPEG, or WebP up to 512 KiB, reject SVG, GIF, HEIC/AVIF, and animated WebP, and reject images whose longest side exceeds 1024 px.
- **AND** `POST /api/viewers/avatar/upload` SHALL apply the same `viewer_avatar` rules.
- **AND** `GET /overlay/assets/{filename}` SHALL serve only stored names that pass the asset-name safety check, including audio and cached portraits.
- **AND** Type SHALL be detected from content, not only the filename extension.

#### Scenario: PNG panel image
- **WHEN** the admin uploads a PNG under the panel size limit
- **THEN** the response is 200 with a generated `filename`

#### Scenario: HEIC upload
- **WHEN** the admin uploads a HEIC image
- **THEN** the response is 400 explaining that PNG or JPEG is required

#### Scenario: Alert PNG
- **WHEN** the admin uploads a PNG as `kind` `alert_image` under 4 MiB
- **THEN** the response is 200 with a generated `filename`

#### Scenario: Alert GIF rejected
- **WHEN** the admin uploads a GIF as `kind` `alert_image`
- **THEN** the response is 400 and no file is stored

#### Scenario: Alert MP3
- **WHEN** the admin uploads a 3-second MP3 as `kind` `alert_sound`
- **THEN** the response is 200 with a generated `filename`

#### Scenario: Viewer avatar GIF rejected
- **WHEN** `POST /api/viewers/avatar/upload` receives a GIF
- **THEN** the response is 400 and no custom portrait is stored

### Requirement: Unreferenced overlay assets may be deleted
`POST /api/overlay/assets/delete` SHALL accept JSON `filename`. The system SHALL delete the file only when no overlay preset panel image, command `image_asset`/`sound_file`, or award `image_asset`/`sound_file` references it. A referenced filename SHALL fail with HTTP 400. Unknown safe names SHALL fail with HTTP 404 or 400 without deleting other files.

#### Scenario: In-use image
- **WHEN** command `gg` references `asset_ab.png` and the operator deletes that filename
- **THEN** the file remains and the request fails with a field or error message that it is in use

### Requirement: Active overlay preset has a targeted action
`POST /api/overlay/activate` SHALL accept JSON body `{"preset_id":"<id>"}`, activate an existing preset without requiring a full config payload, and return the updated public config representation. A successful action MUST broadcast the existing `overlay_settings` event so unpinned overlays and other admin clients update.

#### Scenario: Successful activation
- **WHEN** the request names an existing preset
- **THEN** the response is HTTP 200 with public config JSON, secrets are omitted, and connected WebSocket clients receive `overlay_settings`

#### Scenario: Missing preset identifier
- **WHEN** the request omits `preset_id` or sends it blank
- **THEN** the response is HTTP 400 with a UI-safe error and configuration remains unchanged

#### Scenario: Unknown preset identifier
- **WHEN** the request names a preset that does not exist
- **THEN** the response is HTTP 400 with a UI-safe error and configuration remains unchanged

#### Scenario: Malformed activation JSON
- **WHEN** the request body is not valid JSON
- **THEN** the response is HTTP 400 with `{"error":"invalid JSON"}`

### Requirement: Viewer portrait files count as overlay-asset references
`POST /api/overlay/assets/delete` SHALL treat `viewers.custom_avatar` and `viewer_identities.avatar_cache` filenames as in-use references, in addition to preset panel images and catalog `image_asset`/`sound_file`. Deleting an in-use portrait filename SHALL fail with HTTP 400 and MUST NOT remove the file.

#### Scenario: Cached portrait in use
- **WHEN** an identity `avatar_cache` is `asset_ab.png` and the operator deletes that filename
- **THEN** the file remains and the request fails as in use

### Requirement: Leaderboard visibility state is readable
`GET /api/leaderboard/visibility` SHALL return the same `state`, `policy`, `visible`, `visible_until`, and `reason` fields used by the WebSocket visibility envelope.

#### Scenario: Dock recovery read
- **WHEN** the dock loads or reconnects while the board is timed
- **THEN** the read returns its current absolute deadline

### Requirement: Leaderboard visibility mutations use POST actions
The API SHALL provide `POST /api/leaderboard/show`, `/api/leaderboard/hide`, `/api/leaderboard/pin`, and `/api/leaderboard/resume`. Show MAY accept `duration_seconds`; omitted duration SHALL use config and an out-of-range duration SHALL return HTTP 400.

#### Scenario: Visibility actions
- **WHEN** a client changes leaderboard visibility
- **THEN** Resume SHALL remain available for compatibility and for UI toggles that clear a manual hide or pin, even though the dock does not expose a standalone Resume control.
- **AND** Successful actions SHALL return the resulting visibility state and broadcast it.
- **AND** Malformed JSON or controller failure SHALL use existing UI-safe error conventions.

#### Scenario: Show with configured duration
- **WHEN** the dock posts an empty object to `/api/leaderboard/show`
- **THEN** the response reports timed visible state using the configured duration

#### Scenario: Explicit duration rejected
- **WHEN** a client posts `duration_seconds` 120
- **THEN** the response is HTTP 400 and state is unchanged

#### Scenario: Resume policy
- **WHEN** the dock posts to `/api/leaderboard/resume`
- **THEN** the response reflects the configured policy after the runtime override is cleared

### Requirement: Greeting definitions use bounded local API contracts
`GET /api/greetings` SHALL return exactly the fixed `new_viewer` and `returning_viewer` definitions with snake_case presentation fields. `POST /api/greetings/update` SHALL require a known `id`, accept the complete editable definition, apply the same field bounds and stored-asset validation as alert commands, and return the saved definition. Unknown ids MUST return HTTP 404; invalid fields MUST return the standard UI-safe field-error response without changing the stored definition.

#### Scenario: Read greeting catalog
- **WHEN** the admin requests `GET /api/greetings`
- **THEN** the response contains both definitions and no secrets or filesystem paths

#### Scenario: Reject unsafe image
- **WHEN** an update contains an absolute path or URL as `image_asset`
- **THEN** the server rejects the field and preserves the previous definition

### Requirement: Viewer update accepts greeting exclusion
`POST /api/viewers/update` SHALL accept optional boolean `greetings_disabled` alongside existing editable viewer fields. Viewer list and detail responses SHALL include `greetings_disabled` as a boolean defaulting to false.

#### Scenario: Persist viewer exclusion
- **WHEN** the operator posts `greetings_disabled` true for a known viewer
- **THEN** subsequent viewer list and detail responses return true

### Requirement: Progression catalogs use local POST-action API contracts
The API SHALL provide `GET /api/progression/levels`, `GET /api/progression/achievements`, and `GET /api/progression/settings` reads. Catalog mutations SHALL use `POST /api/progression/levels/create`, `/update`, `/delete`, `POST /api/progression/achievements/create`, `/update`, `/delete`, and `POST /api/progression/settings/update`, with ids in snake_case JSON bodies. Invalid fields MUST return the existing UI-safe field-error shape and MUST NOT partially persist or reconcile a rule.

#### Scenario: Reject an unsupported metric
- **WHEN** achievement create receives an unknown `metric`
- **THEN** it returns HTTP 400 with a field error and creates no definition or revision

#### Scenario: Delete with an id body
- **WHEN** the operator deletes a non-baseline level
- **THEN** the client posts its `id` to `/api/progression/levels/delete` and no identifier appears in the path

### Requirement: Viewer directory JSON includes session_count
`GET /api/viewers` and `GET /api/viewers/get` SHALL include integer `session_count` on each returned viewer. The field SHALL be present even when the value is 0. Existing period counter field names MUST remain unchanged. Clients that ignore unknown members MUST keep working.

#### Scenario: List includes the field
- **WHEN** the admin lists viewers
- **THEN** each viewer object includes `session_count` as an integer

#### Scenario: Get includes the same value
- **WHEN** the admin opens a known viewer via `GET /api/viewers/get`
- **THEN** that viewer object includes the same `session_count` as the list row

### Requirement: Viewer progression reads do not expose locked secrets
`GET /api/viewers/get` SHALL include current level, next-level progress, unlocked achievements, permitted in-progress achievements, and `progression_alerts_disabled`. `GET /api/viewers` SHALL include only the current level summary and the exclusion flag. Responses MUST omit locked secret definition and progress details.

#### Scenario: Viewer directory read
- **WHEN** the admin lists viewers
- **THEN** each viewer includes a nullable current-level summary without embedding the achievement catalog

### Requirement: Leaderboard reads expose optional level summaries
`GET /api/leaderboard` entries SHALL include a nullable `level` summary with stable id, title, and minimum all-time XP. The addition MUST NOT change rank, period counters, eligibility, or existing fields.

#### Scenario: Existing leaderboard reader
- **WHEN** a client ignores the new `level` member
- **THEN** it can continue reading rank, display name, portrait, XP, and message count unchanged

### Requirement: Session history uses bounded GET reads
`GET /api/sessions` SHALL accept an optional limit from 1 through 50 and opaque cursor and return newest-first session summaries plus optional `next_cursor`. `GET /api/sessions/get` SHALL require `id` as a query parameter and return one session detail or HTTP 404. Each summary and detail SHALL include `title` when the operator saved one.

#### Scenario: History query bounds
- **WHEN** a client requests session history
- **THEN** Responses SHALL use snake_case, bounded ranking and achievement arrays, RFC3339 timestamps, and MUST NOT expose raw chat, source-message identifiers, filesystem paths, or hidden achievement definitions.

#### Scenario: List first page
- **WHEN** the admin requests `/api/sessions?limit=20`
- **THEN** at most twenty summaries and an optional opaque continuation cursor are returned

#### Scenario: Unknown session
- **WHEN** `/api/sessions/get?id=missing` is requested
- **THEN** the server returns HTTP 404 with a short JSON error

### Requirement: New stream accepts an optional title
`POST /api/sessions/start` SHALL accept an empty body or a JSON object with optional `title`. The title SHALL be trimmed. An empty title SHALL start an untitled session. A title longer than 140 Unicode scalar values, or one that contains a control character, SHALL return HTTP 400 and MUST NOT end the current session.

#### Scenario: Session naming
- **WHEN** the operator starts a stream
- **THEN** `GET /api/sessions/title-suggestion` SHALL return `title` and, when a live title was found, `platform` of `twitch`, `youtube`, or `vk`, choosing the first non-empty live title in that order among enabled connections.
- **AND** YouTube SHALL prefer the signed-in broadcast title and otherwise read the public live page.
- **AND** Twitch and VK titles SHALL be read from the public live metadata for the configured channel.
- **AND** A platform that is offline, disabled, or unreachable SHALL be skipped.
- **AND** Lookup failure MUST NOT fail the suggestion request; the response title is then empty.
- **AND** The suggestion MUST NOT be stored until the operator confirms New stream.

#### Scenario: Start a named stream
- **WHEN** the operator posts `{"title":"Phantom Reapers"}` to `/api/sessions/start`
- **THEN** the new session summary and detail include that title and the ended session stays untitled

#### Scenario: Reject an oversized title
- **WHEN** the posted title is longer than 140 Unicode scalar values
- **THEN** the server returns HTTP 400 and the current session id is unchanged

#### Scenario: No live title
- **WHEN** no enabled platform currently publishes a live title
- **THEN** `/api/sessions/title-suggestion` returns HTTP 200 with an empty title

### Requirement: Recap reads expose current state safely
`GET /api/stream-recaps/current` SHALL return the open `session_id`, a bounded current-session `session` detail, runtime `visible`, nullable `window` (`session`, `all`, or null when hidden), stored current-session `snapshot` or null, and current `all_time` presentation.

#### Scenario: Recap response fields
- **WHEN** a client requests recap state
- **THEN** A visible session snapshot SHALL use the same bounded public wire shape sent to the overlay.
- **AND** `snapshot` MUST remain the immutable stored session recap when one exists, including while `window` is `all`.
- **AND** `all_time` SHALL be computed on read and MUST NOT be persisted.
- **AND** The current `session` detail MAY continue reflecting normalized activity after an immutable snapshot was captured.
- **AND** The read MUST NOT create or modify a snapshot.

#### Scenario: Current session not captured
- **WHEN** the current session has no recap
- **THEN** the response identifies and summarizes the session with `visible` false, `window` null, and `snapshot` null
- **AND** an `all_time` object is present

#### Scenario: All-time visible after session capture
- **WHEN** a snapshot is stored and all-time is visible
- **THEN** `visible` is true, `window` is `all`, `snapshot` matches the stored payload, and `all_time` is present

### Requirement: Recap mutations use POST actions
`POST /api/stream-recaps/show` SHALL require JSON `session_id`, atomically create or reuse the current-session snapshot, make recap visible with `window` `session`, broadcast state, and return `visible` true, `window` `session`, and the snapshot.

#### Scenario: Recap actions
- **WHEN** a client changes the recap
- **THEN** `POST /api/stream-recaps/hide` SHALL accept `{}`, make recap hidden with `window` null, broadcast state, and return `visible` false.
- **AND** Invalid JSON or ids SHALL return HTTP 400, stale/non-current session ids HTTP 409, unavailable storage HTTP 503, and unexpected failures HTTP 500 without leaking details.

#### Scenario: Show current session
- **WHEN** a valid current `session_id` is posted to `/api/stream-recaps/show`
- **THEN** the response contains the committed bounded snapshot, `visible` true, and `window` `session`

#### Scenario: Hide is idempotent
- **WHEN** `/api/stream-recaps/hide` is called while recap is already hidden
- **THEN** it succeeds with `visible` false and no snapshot is deleted

#### Scenario: Old session cannot be replayed
- **WHEN** a completed historical session id is posted to Show
- **THEN** the request returns HTTP 409 and production visibility is unchanged

#### Scenario: Hide after all-time
- **WHEN** `/api/stream-recaps/hide` is called while all-time is visible
- **THEN** it succeeds with `visible` false and `window` null
- **AND** no snapshot is deleted

### Requirement: The recap page is a supported static read
`GET /overlay/recap` and its trailing-slash asset path SHALL be served alongside existing overlay pages without shadowing another route. The route MUST remain local and embeddable in OBS.

#### Scenario: Open recap page
- **WHEN** OBS requests `/overlay/recap`
- **THEN** the server returns the recap document rather than the chat or alert page

### Requirement: Command catalog exposes social action fields
`GET /api/commands` and successful `POST /api/commands/create` and `POST /api/commands/update` SHALL include `action` values `alert`, `show_leaderboard`, `like`, and `buff`. Like requests MUST include `award_id`; omitted or unknown ids SHALL return HTTP 400 with a field error on `award_id`.

#### Scenario: Social command fields
- **WHEN** a client reads or updates a social command
- **THEN** Buff requests MUST include `points` as an integer from 1 through 1000; omitted or out-of-range values SHALL return HTTP 400 with a field error on `points`.
- **AND** Alert and show-leaderboard saves MUST ignore or clear those social fields.
- **AND** Routes stay POST-action.

#### Scenario: Create like via API
- **WHEN** the client posts `POST /api/commands/create` with `trigger` `like`, `action` `like`, and `award_id` `viewer_like`
- **THEN** `GET /api/commands` returns that action and award id

#### Scenario: Buff points required
- **WHEN** the client posts action `buff` without `points`
- **THEN** the response is HTTP 400 with a field error on `points`

### Requirement: Config and levels expose social policy
`GET /api/config` and successful config updates SHALL include `buffs_per_award_per_viewer` and `buff_max_unique_viewers` as integers ≥ 0. Level get/create/update JSON SHALL include `like_quota` and `buff_quota` as integers 0–100. Unknown fields MUST still be rejected. Identifiers stay in query or JSON bodies.

#### Scenario: Read defaults
- **WHEN** the admin requests `GET /api/config` after additive defaults
- **THEN** the JSON includes `buffs_per_award_per_viewer` 1 and `buff_max_unique_viewers` 5

#### Scenario: Invalid cap
- **WHEN** an update sets `buff_max_unique_viewers` to -1
- **THEN** the save is rejected with a field error on `buff_max_unique_viewers`

### Requirement: Command JSON includes aliases
`GET /api/commands` and successful `POST /api/commands/create` and `POST /api/commands/update` responses SHALL include `aliases` as a JSON array of slugs (empty array when none). Create and update requests MAY include `aliases`. Omitted `aliases` SHALL mean an empty list. Unknown fields MUST still be rejected.

#### Scenario: Alias representation
- **WHEN** a client exchanges command data
- **THEN** Duplicate, invalid, or colliding aliases MUST return HTTP 400 with a field error on `aliases`.
- **AND** A trigger that collides with another command's alias MUST return HTTP 400 with a field error on `trigger`.
- **AND** Routes stay POST-action; no new command endpoints.

#### Scenario: List includes aliases
- **WHEN** the operator saved `heat` with alias `heate`
- **THEN** `GET /api/commands` returns that command with `aliases` `["heate"]`

#### Scenario: Create with aliases
- **WHEN** the client posts `POST /api/commands/create` with `trigger` `heat` and `aliases` `["heate"]`
- **THEN** the response includes those aliases and later `!heate` can match

#### Scenario: Collision on aliases
- **WHEN** `POST /api/commands/update` sets `aliases` to a slug already used as another command's trigger
- **THEN** the response is HTTP 400 with a field error on `aliases` and the stored catalog is unchanged

#### Scenario: Trigger collides with alias
- **WHEN** `POST /api/commands/create` uses a `trigger` that equals another command's alias
- **THEN** the response is HTTP 400 with a field error on `trigger`

#### Scenario: Omitted aliases
- **WHEN** `POST /api/commands/create` omits `aliases`
- **THEN** the stored command has `aliases` `[]`

### Requirement: Recent messages include in-memory command outcomes
`GET` recent-message responses SHALL include optional `command_outcome` on a message when the process still holds an outcome for that platform plus source id. The object SHALL use `trigger`, `status` (`fired`, `cooldown`, or `rejected`), and integer `cooldown_remaining_ms` matching the live `command_outcome` frame at read time.

#### Scenario: Outcome history
- **WHEN** a client retrieves recent messages
- **THEN** When `status` is `rejected`, the object SHALL include `reason` and MAY include `reason_label` as on the WebSocket frame.
- **AND** Messages without a stored outcome MUST omit the field.
- **AND** A process restart MUST NOT reconstruct outcomes from SQLite.

#### Scenario: Recent cooldown line
- **WHEN** admin or dock loads recent messages during an active cooldown
- **THEN** the matching command message includes `command_outcome.status` `cooldown` and remaining milliseconds greater than zero

#### Scenario: Ordinary chat omitted
- **WHEN** a recent line was never a matched command
- **THEN** the message object has no `command_outcome` field

### Requirement: Grant conflict is HTTP 409
`POST /api/awards/grant` SHALL return HTTP 409 with a UI-safe JSON error when the same `award_id` was already granted for the request's `platform` and non-empty `message_id`. The response MUST NOT leak internals. Successful grants and existing 400/500 mappings remain unchanged.

#### Scenario: Duplicate like
- **WHEN** the client posts a second grant with the same `platform`, `message_id`, and `award_id` `like`
- **THEN** the response is HTTP 409 and no new award JSON success body is returned

### Requirement: Recent messages include granted award ids
`GET /api/messages/recent` SHALL include `granted_award_ids` on a message when at least one durable award event records that message's `platform` and source `id`. The field SHALL be a JSON array of award ids, unique, in grant order from oldest to newest. Messages with no such events MUST omit the field. The array MUST NOT include buff events, command events, or award events that lack a matching source message id. A process restart SHALL still restore ids from SQLite.

#### Scenario: Restored like
- **WHEN** the operator granted `like` on message `twitch`/`abc` and later loads recent messages
- **THEN** that message object includes `granted_award_ids` `["like"]`

#### Scenario: Two types
- **WHEN** Joke then Advice were granted on the same source message
- **THEN** `granted_award_ids` is `["joke","advice"]`

#### Scenario: Ordinary chat
- **WHEN** a recent line has never received an award
- **THEN** the message object has no `granted_award_ids` field

### Requirement: All-time recap show is a POST action
`POST /api/stream-recaps/show-all` SHALL accept `{}`, compute the bounded all-time presentation, make recap visible with `window` `all`, broadcast state, and return `visible` true, `window` `all`, and `all_time`. The request MUST NOT require a `session_id`, MUST NOT write `stream_recaps`, and MUST NOT change session counters. Invalid JSON SHALL return HTTP 400, unavailable storage HTTP 503, and unexpected failures HTTP 500 without leaking details.

#### Scenario: Show all-time
- **WHEN** `{}` is posted to `/api/stream-recaps/show-all`
- **THEN** the response contains `visible` true, `window` `all`, and bounded all-time totals and ranking
- **AND** no snapshot row is inserted

#### Scenario: Show all-time rejects extra fields
- **WHEN** the body includes `session_id` or unknown members
- **THEN** the request returns HTTP 400 and visibility is unchanged

### Requirement: Scoped interactive settings saves
POST /api/config/update SHALL accept ai_section values providers, characters, speech, commands and stop. It SHALL merge the chosen section against current settings while holding the configuration mutation lock. The full-config operation remains available when the query parameter is omitted.

#### Scenario: Concurrent editor saves
- **WHEN** a stale provider editor saves after a character was added
- **THEN** the persisted configuration includes the new provider profile and the new character

### Requirement: Local character preview action
`POST /api/ai-messages/preview` SHALL accept only `character_id` and `text` in a bounded JSON object. It SHALL use saved settings and return `prepared`, `presentation`, optional base64 `audio`, `audio_mime`, and `duration_seconds`. It MUST use the standard error envelope for invalid input, unavailable service, conflict and provider failure, and disable response caching.

#### Scenario: Preview response
- **WHEN** an operator submits a valid request
- **THEN** the endpoint returns the isolated preview result without generating a WebSocket alert
- **WHEN** the body contains unknown fields or trailing JSON
- **THEN** it is rejected before calling a provider

### Requirement: Optional timer at session start
POST /api/sessions/start SHALL accept an optional timer object with enabled and duration_minutes alongside title. Invalid input MUST leave the session and preferences intact.

#### Scenario: Legacy client
- **WHEN** the request is empty or title-only
- **THEN** saved timer choices apply and the existing start response is preserved

#### Scenario: Invalid duration
- **WHEN** a supplied duration is nonpositive, fractional or not divisible by five
- **THEN** return HTTP 400 before session transition

### Requirement: Timer actions
GET /api/sessions/timer SHALL return session_id, revision, enabled, duration_minutes, started_at and deadline_at with nullable RFC3339 timestamps when off. POST /api/sessions/timer SHALL require matching session_id and revision and return the committed snapshot.

#### Scenario: Update
- **WHEN** action is start or set_duration with valid duration_minutes, extend with minutes of 5, 15 or 30, or disable, in an applicable state
- **THEN** the current timer changes once and revision advances

#### Scenario: Stale edit
- **WHEN** another action or stream transition supersedes the supplied snapshot
- **THEN** return HTTP 409 without applying the action

#### Scenario: Invalid action
- **WHEN** an unknown action, malformed payload or unsupported extension is submitted
- **THEN** return HTTP 400 without mutation
