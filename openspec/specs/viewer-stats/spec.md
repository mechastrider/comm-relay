# Viewer Stats

## Purpose

Track contribution as XP in session, day, and all-time windows. Count every identified chat line as a message, but grant XP only from operator awards and a capped silent activity policy.

## Requirements

### Requirement: Chat lines with a stable identity update durable counters
When an ingested chat line has a non-empty `platform` and `user_id`, the system SHALL upsert that identity onto a canonical viewer and increment that viewer's `message_count` by 1 for all-time, the current stream session, and the current stats day. The line MUST NOT add XP by itself.

#### Scenario: Message accounting
- **WHEN** a chat line is counted
- **THEN** After the count update, the system MAY grant activity XP as specified in the activity requirement.
- **AND** After command matching, a line that does not match an enabled command SHALL atomically record whether it is the canonical viewer's first ordinary message ever and first ordinary message in the current stream session for greeting qualification.
- **AND** Greeting qualification MUST NOT itself alter `xp` or `message_count`.
- **AND** Lines without `user_id` SHALL still appear in live chat and MUST NOT create a viewer or change counters.

#### Scenario: First message from a Twitch user
- **WHEN** a Twitch message arrives with `user_id` `42` and display name `Alice` and activity is enabled
- **THEN** a viewer exists for identity `twitch`/`42` with `message_count` 1 and XP equal to `activity_xp` in session, day, and all-time

#### Scenario: Repeat message
- **WHEN** the same identity sends another counted message before `activity_interval_seconds` has elapsed
- **THEN** that viewer's `message_count` increases and last-seen name/avatar reflect the new line and XP is unchanged by that line

#### Scenario: Missing user id
- **WHEN** a chat line has an empty `user_id`
- **THEN** no viewer row is created and existing counters stay unchanged

#### Scenario: First ordinary line after command
- **WHEN** a new identified viewer sends an enabled command followed by an ordinary line
- **THEN** both lines increment existing message counters and only the ordinary line establishes the greeting markers

#### Scenario: Concurrent duplicate intake
- **WHEN** two ordinary lines for the same canonical viewer are processed concurrently before any marker exists
- **THEN** exactly one line is committed as first-ever and first-in-session for greeting qualification

### Requirement: Identities stay distinct until the operator merges them
Each `(platform, user_id)` pair SHALL map to exactly one canonical viewer. The same display name on two platforms MUST remain two viewers until the operator merges them. The system MUST NOT auto-merge by username or display name.

#### Scenario: Same nick on two platforms
- **WHEN** Twitch user `42` and YouTube user `UC1` both display as `Alice`
- **THEN** the admin viewer list shows two viewers until a merge succeeds

### Requirement: Operator can merge two viewers
`POST /api/viewers/merge` SHALL accept JSON `from_id` and `into_id`.

#### Scenario: Merge reconciliation
- **WHEN** the operator merges two viewer records
- **THEN** On success the system SHALL move all identities from the source viewer onto the target; consolidate all-time counters and every current or historical session and day stats row; reassign interaction history and progression history using their capability-specific collision rules; combine opt-out flags restrictively; hide the source from lists and leaderboards; and record an audit of the merge.
- **AND** The entire merge MUST be atomic and MUST NOT emit retrospective alerts.
- **AND** Merging a viewer into itself SHALL be rejected.
- **AND** Unmerge is not provided.

#### Scenario: Cross-platform merge
- **WHEN** the operator merges viewer A into viewer B
- **THEN** both identities appear on B, every overlapping period is summed exactly once, non-overlapping historical periods remain available, and A no longer appears in `GET /api/viewers` or leaderboards

#### Scenario: Self-merge rejected
- **WHEN** `from_id` equals `into_id`
- **THEN** the request fails with HTTP 400 and no counters, identities, facts, or histories change

#### Scenario: Merge fails midway
- **WHEN** any historical row cannot be consolidated safely
- **THEN** the transaction rolls back and both canonical viewers remain unchanged

### Requirement: Stream session and stats day are independent periods
The system SHALL keep one open stream session, creating one on startup if necessary. Starting a session SHALL reset session counters and greeting eligibility while preserving daily and all-time totals. With `auto_start_stream` enabled (default), eligible chat activity SHALL start an untitled session when its local stats day is later than the open session’s start day. The stats day begins at `day_reset_hour` (0–23, default 6) in the operator’s local timezone.

#### Scenario: No eligible viewer input
- **WHEN** only the clock advances, settings are saved, or bot, AI, service, hidden or unidentified messages arrive
- **THEN** the current session continues

#### Scenario: New stream
- **WHEN** the operator confirms a new stream
- **THEN** session `message_count` and `xp` for every viewer start at 0 and all-time plus day totals stay unchanged

#### Scenario: Overnight session before reset hour
- **WHEN** `day_reset_hour` is 6 and a session runs from 22:00 to 02:00 local time
- **THEN** those messages share one stats day and one session

#### Scenario: New stream greeting period
- **WHEN** the operator starts a new stream and a known viewer sends an ordinary message
- **THEN** the message is first in the new session even when the viewer has current-day activity

#### Scenario: Restart mid-session
- **WHEN** the process restarts after a viewer's first ordinary session message
- **THEN** a later message in the same session is not treated as first in session

#### Scenario: First viewer activity after a quiet weekend
- **WHEN** an eligible message arrives several stats days after the open session began
- **THEN** exactly one session starts and the triggering activity belongs to it
- **AND** subsequent activity on that stats day reuses it

#### Scenario: Automatic start disabled
- **WHEN** a viewer sends a message on a later stats day with automatic starts disabled
- **THEN** the current session continues until the operator starts another stream

### Requirement: Admin can list, search, and open a viewer
`GET /api/viewers` SHALL return canonical viewers (not hidden merge sources) with last-seen identity fields, counters for session, day, and all-time, integer `session_count`, and `platforms`: a JSON array of unique platform ids for that viewer. Period counters SHALL use `xp` and `message_count`.

#### Scenario: Viewer browsing
- **WHEN** the operator inspects audience records
- **THEN** `session_count` SHALL be the number of stream sessions in which that viewer has `message_count` greater than 0 and MUST NOT change with the operator's selected session/day/all-time period.
- **AND** `session_count` MUST NOT be confused with `session_message_count`.
- **AND** The payload MUST NOT include `score`.
- **AND** Platform ids SHALL be unique, lowercase, and ordered with the last-seen platform first, then remaining identities by last-seen time descending.
- **AND** The list MUST NOT include `identities` or per-identity logins.
- **AND** An optional `q` query SHALL filter by a case-insensitive Unicode substring of the canonical display name and of every linked identity's display name, username, or platform user id, including identities joined by a merge.
- **AND** ASCII-only case folding is not sufficient.
- **AND** `GET /api/viewers/get` SHALL accept `id` as a query parameter and return that viewer's identities, the same period `xp` counters, and the same `session_count`.
- **AND** Viewer identifiers MUST appear in query or JSON bodies, never as `/api/{id}` path segments.

#### Scenario: Search by name
- **WHEN** the operator requests `GET /api/viewers?q=alice`
- **THEN** the JSON lists matching canonical viewers using snake_case fields including `message_count` and `xp` per period plus `session_count` and omits `score`

#### Scenario: Cyrillic substring matches every linked nick
- **WHEN** a viewer is shown as `Зритель` but a merged identity has display name or username `Айрат`, and the operator requests `GET /api/viewers?q=ай`
- **THEN** that canonical viewer is included
- **AND** a viewer named `Борис` is not included

#### Scenario: Merged viewer platforms on the list
- **WHEN** a canonical viewer has Twitch and YouTube identities and Twitch is last seen
- **THEN** `GET /api/viewers` includes that viewer with `platforms` `["twitch","youtube"]` and omits `identities`

#### Scenario: Duplicate platform ids are collapsed
- **WHEN** a viewer has two identities on the same platform
- **THEN** `platforms` contains that platform id once

#### Scenario: Open card
- **WHEN** the operator requests `GET /api/viewers/get?id=<viewer id>` for a known viewer
- **THEN** the JSON includes identities (`platform`, `user_id`, last-seen names/avatar), period `xp` counters, and `session_count`

### Requirement: Participating stream count matches Veteran
`session_count` SHALL equal the number of distinct stream sessions in which the canonical viewer has at least one counted chat line. A session whose only durable activity is XP (award or activity grant) with zero messages MUST count as 0 toward `session_count`. After a successful merge, the target viewer's `session_count` SHALL equal that same participation count for the merged history.

#### Scenario: Three streams with chat
- **WHEN** a viewer sends at least one counted message in each of three stream sessions
- **THEN** list and get return `session_count` 3

#### Scenario: Award-only session excluded
- **WHEN** a viewer receives an award in a session and never sends a counted message in that session
- **THEN** that session does not increase `session_count`

#### Scenario: Merge consolidates participation
- **WHEN** the operator merges viewer A into viewer B and their histories share or add sessions with messages
- **THEN** B's `session_count` equals the number of distinct sessions in which the merged viewer has `message_count` greater than 0

### Requirement: Operator may set a canonical display name
`POST /api/viewers/update` SHALL accept JSON `id` and optional `display_name`. A non-empty `display_name` SHALL override the name shown in admin and leaderboards for that canonical viewer. Clearing it SHALL fall back to the last-seen identity display name.

#### Scenario: Override name
- **WHEN** the operator saves display name `Commander` on a viewer
- **THEN** subsequent list, card, and leaderboard payloads use `Commander` for that viewer

### Requirement: Operator awards add score independently of chat ingest
When an award grant succeeds, including a successful viewer `like` command grant of a catalog award, the system SHALL add the award `points` to the **recipient** canonical viewer's `xp` for all-time, the current stream session, and the current stats day. A successful buff SHALL add the buff command `points` to the recipient the same way. Command matching of `alert` and `show_leaderboard` MUST NOT change `xp`. The giver of a like or buff MUST NOT receive XP from that action.

#### Scenario: Advice during a session
- **WHEN** a viewer with session XP 3 is granted Advice (50) by the operator
- **THEN** session, day, and all-time `xp` each increase by 50 and `message_count` is unchanged by the grant

#### Scenario: Leaderboard updates
- **WHEN** an award grant succeeds
- **THEN** subsequent leaderboard snapshots include the new `xp` without waiting for another chat line

#### Scenario: Peer like
- **WHEN** Alice successfully likes Bob with bound award points 5
- **THEN** Bob's session, day, and all-time `xp` each increase by 5
- **AND** Alice's XP is unchanged by that like

#### Scenario: Buff
- **WHEN** Alice successfully buffs Bob's operator award by 5 points
- **THEN** Bob's session, day, and all-time `xp` each increase by 5
- **AND** Alice's XP is unchanged by that buff

### Requirement: Activity grants capped XP for regular participation
For counted chat lines with stable identities, the system SHALL award activity XP only when enabled and within the session and interval limits.

#### Scenario: Activity eligibility
- **WHEN** the system evaluates a counted chat line
- **THEN** When a counted chat line has a stable identity, the system SHALL grant `activity_xp` once to session, day, and all-time `xp` if all of the following are true:
  - `activity_interval_seconds`, `activity_session_limit`, and `activity_xp` are each greater than 0;
  - the viewer has fewer than `activity_session_limit` activity grants in the current stream session;
  - and either the viewer has no activity grant in this session yet or at least `activity_interval_seconds` have elapsed since that viewer's last activity grant in this session.
- **AND** A successful activity grant MUST NOT enqueue an overlay alert and MUST NOT appear in the Reward picker.
- **AND** A process restart MUST preserve the session grant count and last-grant time so the cap and interval are not reset.
- **AND** If any of the three settings is 0, the system MUST NOT grant activity XP.

#### Scenario: First counted line in a session
- **WHEN** activity settings are interval 300, limit 10, and xp 1, and a known identity sends their first counted line of the session
- **THEN** that viewer's session, day, and all-time XP each increase by 1 and no alert is broadcast

#### Scenario: Interval not elapsed
- **WHEN** the same identity sends another counted line 60 seconds later with interval 300
- **THEN** XP is unchanged by that line

#### Scenario: Session limit reached
- **WHEN** a viewer already has 10 activity grants in the current session and the interval has elapsed
- **THEN** a further counted line increments `message_count` only

#### Scenario: Activity disabled
- **WHEN** `activity_xp` is 0 and a known identity sends a counted line
- **THEN** `message_count` increases and XP is unchanged by activity

#### Scenario: Restart mid-session
- **WHEN** a viewer has 3 activity grants this session, the process restarts, and they send another counted line inside the interval
- **THEN** no fourth activity grant is created

### Requirement: Canonical viewers expose a resolved portrait
`GET /api/viewers` and `GET /api/viewers/get` SHALL include `avatar_url` as the resolved portrait for that canonical viewer.

#### Scenario: Resolved portrait selection
- **WHEN** a client requests a canonical viewer
- **THEN** Resolution SHALL be: custom overlay-asset URL when custom portraits are enabled and a custom file is stored; otherwise a locally cached platform portrait URL when a cache file exists; otherwise the last-seen identity remote `avatar_url` when present; otherwise the field SHALL be omitted.
- **AND** `GET /api/viewers/get` SHALL also include `custom_avatar` as the stored filename or omit it, and `leaderboard_hidden` as a boolean defaulting to false.
- **AND** List payloads MUST still omit `identities`.

#### Scenario: Cached platform portrait on the list
- **WHEN** a viewer has no custom portrait and a cached platform image filename is stored
- **THEN** `GET /api/viewers` includes `avatar_url` pointing at `/overlay/assets/{filename}` for that viewer

#### Scenario: Custom portrait overrides cache
- **WHEN** custom portraits are enabled and the viewer has a stored `custom_avatar`
- **THEN** list and card `avatar_url` use that custom file even if a platform cache file exists

#### Scenario: Custom portraits disabled
- **WHEN** `custom_avatars_enabled` is false and the viewer has a custom file plus a platform cache
- **THEN** resolved `avatar_url` uses the platform cache, not the custom file

### Requirement: Operator can upload and clear a custom portrait
`POST /api/viewers/avatar/upload` SHALL accept multipart form fields `id` (canonical viewer id) and `file`. On success it SHALL store a generated overlay-asset filename on that viewer, replace any previous custom file that is no longer referenced, and return `{"updated":true,"filename":"<stored name>"}`.

#### Scenario: Custom portrait changes
- **WHEN** the operator updates a portrait
- **THEN** `POST /api/viewers/avatar/clear` SHALL accept JSON `id`, remove the custom association, and return `{"updated":true}`.
- **AND** Clearing MUST NOT delete a file still referenced as a platform cache or by another viewer.
- **AND** Unknown viewer ids SHALL return HTTP 404.
- **AND** Upload validation SHALL match overlay-asset `kind` `viewer_avatar`.

#### Scenario: Upload PNG
- **WHEN** the operator uploads a PNG under the viewer-avatar size limit for a known viewer
- **THEN** later list, card, leaderboard, alert, and chat fills use `/overlay/assets/{filename}` while custom portraits are enabled

#### Scenario: Clear custom
- **WHEN** the operator clears a custom portrait
- **THEN** resolved `avatar_url` falls back to cache or last-seen remote URL

### Requirement: Operator can hide a viewer from rankings
`POST /api/viewers/update` SHALL accept optional JSON `leaderboard_hidden` as a boolean in addition to optional `display_name`. When true, that canonical viewer MUST be omitted from `GET /api/leaderboard` and `leaderboard` WebSocket snapshots for every period, and remaining rows SHALL be re-ranked from 1. Hidden viewers MUST remain in `GET /api/viewers` and the Audience directory. Merge-source `hidden` viewers stay excluded from both lists as today.

#### Scenario: Hide streamer
- **WHEN** the operator sets `leaderboard_hidden` true on the viewer who currently ranks 1
- **THEN** that viewer is absent from the next leaderboard snapshot and the previous rank 2 becomes rank 1

#### Scenario: Hidden viewer stays in Audience
- **WHEN** a viewer is leaderboard-hidden
- **THEN** `GET /api/viewers` still includes that viewer with `leaderboard_hidden` true

### Requirement: Channel account is omitted from rankings
The system SHALL omit a canonical viewer from every leaderboard period when that viewer is the operator's channel account.

#### Scenario: Ranking exclusions
- **WHEN** the application ranks viewers
- **THEN** A match is a Twitch, YouTube, or VK identity whose username, display name, or user id equals the configured Twitch channel, YouTube channel handle, or VK channel slug after trimming decorations, or any viewer observed with a `broadcaster` or `owner` badge.
- **AND** Omission MUST re-rank the remaining rows, MUST survive merge onto the surviving canonical viewer, and MUST NOT set `leaderboard_hidden` or remove the viewer from Audience.
- **AND** Empty channel settings MUST NOT omit viewers by name.
- **AND** Clearing a channel setting MUST NOT return a previously marked account to the ranking.

#### Scenario: Twitch login outranks everyone else
- **WHEN** the configured Twitch channel login matches the viewer with the highest XP
- **THEN** that viewer is absent from the next leaderboard snapshot and the next viewer becomes rank 1
- **AND** Audience still lists the channel account with `leaderboard_hidden` unchanged

#### Scenario: YouTube owner badge
- **WHEN** a YouTube chat line carries an owner badge for a viewer who is not matched by channel handle
- **THEN** later leaderboard snapshots omit that canonical viewer

### Requirement: Platform avatar URLs are cached locally
When an ingested identity has a non-empty remote `avatar_url`, the system SHALL attempt to download that image into the overlay-assets directory and record the stored filename on that identity. Only connector-supplied avatar URLs SHALL be fetched, never URLs from chat text.

#### Scenario: Avatar cache behavior
- **WHEN** the application resolves a platform image
- **THEN** Fetches MUST use HTTPS, reject loopback and private destinations, cap size, sniff PNG/JPEG/WebP, and MUST NOT follow redirects onto private addresses.
- **AND** Fetch failure MUST leave the remote URL in place and MUST NOT fail chat ingest.
- **AND** Subsequent resolution SHALL prefer the cached file over the remote URL.

#### Scenario: YouTube photo arrives
- **WHEN** a counted YouTube line includes a profile image URL
- **THEN** after a successful cache write, later list and overlay payloads use the local `/overlay/assets/{filename}` for that viewer

#### Scenario: Cache miss does not drop chat
- **WHEN** the remote avatar host times out
- **THEN** the chat line is still stored and broadcast, and `avatar_url` may remain the remote URL

### Requirement: Historical session aggregates remain queryable
Every stream session SHALL retain its start time, optional operator title, optional next-session boundary time, and per-viewer message and XP rows after a new session begins. A title is stored only for the session created by `POST /api/sessions/start`. The automatic session opened at startup SHALL stay untitled. An empty title SHALL remain empty.

#### Scenario: Historical queries
- **WHEN** the operator requests a past session
- **THEN** Session summary and detail reads SHALL calculate participation, message, XP, and ranking data for the selected `session_id` rather than silently substituting the current session.
- **AND** A recap `captured_at`, when present, SHALL be the authoritative closing cutoff shown for that recap; the next-session boundary MUST NOT be labelled as the end-of-stream time.

#### Scenario: Read prior ranking
- **WHEN** the operator opens a prior session after starting a new one
- **THEN** the detail uses that prior session's stored viewer rows and does not show current-session totals

#### Scenario: Session without recap
- **WHEN** an old session has only a later next-session boundary
- **THEN** the UI does not present that boundary as a confirmed stream-end time
