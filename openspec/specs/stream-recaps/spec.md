# stream-recaps Specification

## Purpose
Define manual, durable end-of-stream recap snapshots and bounded session history without changing the existing operator-controlled session boundary.

## Requirements

### Requirement: Recap capture is manual, immutable, and session-safe
The system SHALL create at most one recap snapshot for the currently open stream session when the operator confirms Show recap. The request MUST identify the expected current `session_id`; a stale or non-current id MUST fail without capturing or showing anything. Capture and snapshot persistence MUST be atomic.

#### Scenario: Snapshot capture
- **WHEN** the operator captures a session recap
- **THEN** Repeating Show for that session SHALL reuse the stored snapshot.
- **AND** Capturing, showing, hiding, or re-showing a recap MUST NOT end the session, create a session, reset counters, or alter XP, achievements, awards, commands, contracts, or leaderboard visibility.

#### Scenario: First confirmed show
- **WHEN** the operator confirms Show recap for the open session and no snapshot exists
- **THEN** one snapshot is committed from that session's state and becomes the visible recap
- **AND** the session id and counters remain unchanged

#### Scenario: Repeat show
- **WHEN** the operator shows a recap again after later chat activity
- **THEN** the previously captured snapshot is shown unchanged

#### Scenario: Stale dialog
- **WHEN** another client starts a new session before an older recap view confirms its prior `session_id`
- **THEN** capture fails with a conflict and no recap becomes visible

### Requirement: Snapshot content is bounded and public-safe
A recap snapshot SHALL contain a format version, snapshot id, session id, session `started_at`, `captured_at`, total participating viewers, total messages, total session XP, at most five leaderboard rows, and at most six achievement groups.

#### Scenario: Public snapshot fields
- **WHEN** the system assembles a recap snapshot
- **THEN** Leaderboard rows SHALL use the final session ordering and include rank, snapshotted display name, optional resolved portrait URL, session XP, message count, and optional current title.
- **AND** Viewers excluded from leaderboards MUST be omitted from ranking rows.
- **AND** Achievement groups SHALL contain only non-backfilled unlocks attributed to that session whose current definition permits announcement and whose viewer has not disabled progression announcements; unlocked secret achievements MAY appear.
- **AND** Repeated occurrences of the same achievement revision for one viewer SHALL be grouped with their count, and groups SHALL be selected by latest unlock time descending.
- **AND** Global live progression-alert toggles MUST NOT suppress an explicitly requested recap.

#### Scenario: Busy session is bounded
- **WHEN** a session has twelve ranked viewers and ten eligible achievement groups
- **THEN** the snapshot contains the top five ranking rows and the six most recently unlocked groups

#### Scenario: Viewer visibility preferences
- **WHEN** a leaderboard-hidden viewer ranks first and another viewer has disabled progression announcements
- **THEN** the first viewer is absent from recap rankings and the second viewer's unlocks are absent from recap achievements

#### Scenario: Empty session
- **WHEN** the operator captures a session with no participation or eligible achievements
- **THEN** a valid zero-total snapshot is created for the closing presentation

### Requirement: Recap visibility is server-authoritative but ephemeral
The server SHALL maintain one runtime recap visibility state: hidden, or visible with `window` `session` plus the stored current-session snapshot, or visible with `window` `all` plus the last all-time presentation. Show session, show all-time, and Hide SHALL broadcast the committed state. Visibility MUST begin hidden after process startup, while stored snapshots remain available. Starting a new session SHALL hide any visible window but MUST NOT delete stored snapshots.

#### Scenario: Restart after capture
- **WHEN** the process restarts after a recap was captured and visible
- **THEN** the snapshot remains in history but the runtime recap state is hidden

#### Scenario: New stream after recap
- **WHEN** the operator starts a new stream while a recap is visible
- **THEN** the recap becomes hidden and the previous snapshot remains readable in session history

#### Scenario: Restart after all-time visible
- **WHEN** the process restarts while all-time recap was visible
- **THEN** runtime recap state is hidden
- **AND** any previously stored session snapshot remains in history

### Requirement: Session history is durable and bounded per response
The system SHALL retain existing stream-session rows, per-viewer session aggregates, attributed interactions, attributed achievement unlocks, and recap snapshots in local SQLite. It SHALL expose cursor-paginated session summaries ordered newest first and a detail for one session.

#### Scenario: Session history paging
- **WHEN** a client retrieves a session history page
- **THEN** A summary SHALL identify whether the session is current and whether it has a recap.
- **AND** A detail SHALL provide aggregate totals, the same bounded public-safe leaderboard and achievement grouping used for capture, and the stored recap when present.
- **AND** The system MUST NOT reconstruct or expose full chat text.

#### Scenario: Historical session without recap
- **WHEN** the operator opens a completed session that predates recap capture
- **THEN** its available aggregate totals and attributed achievements are shown without inventing a stored recap

#### Scenario: Large history
- **WHEN** more sessions exist than the requested page limit
- **THEN** the response contains no more than that limit and provides an opaque cursor for the next page

### Requirement: All-time recap is live status, not a capture
The system SHALL compute a bounded all-time presentation from current canonical viewer aggregates without writing `stream_recaps`. Unique `viewer_count` SHALL be the number of non-hidden canonical viewers with all-time `message_count` greater than 0. `message_count` and `xp` totals SHALL be the sums of those all-time fields over non-hidden canonical viewers.

#### Scenario: All-time totals
- **WHEN** the operator requests an all-time recap
- **THEN** Ranking SHALL contain at most five rows using the same eligibility, ordering, portraits, and optional titles as `GET /api/leaderboard` with `period` `all`.
- **AND** The all-time presentation MUST omit achievement groups.
- **AND** Showing, switching to, or hiding all-time MUST NOT create, replace, or delete a session snapshot and MUST NOT start, end, or reset a session.

#### Scenario: Show all-time without a session snapshot
- **WHEN** the current session has no stored recap and the operator shows the all-time window
- **THEN** recap becomes visible with all-time totals and ranking
- **AND** no `stream_recaps` row is created

#### Scenario: Switch away from a captured session
- **WHEN** a session snapshot is stored and visible and the operator shows all-time
- **THEN** the stored snapshot bytes remain unchanged
- **AND** the visible recap shows all-time status without achievement groups

#### Scenario: Unique viewers exclude silent XP-only identities
- **WHEN** one canonical viewer has all-time XP and zero messages and another has messages
- **THEN** all-time `viewer_count` is 1
- **AND** totals still include the first viewer's XP

### Requirement: Recap presentation has one visible window
Runtime recap state SHALL be hidden, or visible with exactly one window: `session` or `all`. Session window SHALL reuse the stored current-session snapshot and existing capture rules. All-time window SHALL use the last computed all-time presentation until the operator hides, switches, shows all-time again, or starts a new stream.

#### Scenario: Presentation transitions
- **WHEN** the operator changes the visible recap
- **THEN** Showing all-time again SHALL recompute from current aggregates.
- **AND** Process restart SHALL start hidden.
- **AND** New stream SHALL hide whichever window is visible without deleting stored snapshots.

#### Scenario: Reshow all-time refreshes status
- **WHEN** all-time is visible and later awards increase all-time XP and the operator shows all-time again
- **THEN** the visible presentation includes the new totals

#### Scenario: Session show remains immutable
- **WHEN** a session snapshot is stored and later activity occurs and the operator shows the session window
- **THEN** the previously captured snapshot is shown unchanged

### Requirement: Recap ranking emblems preserve captured level identity
Recap ranking rows SHALL carry an optional built-in `emblem` alongside the level `title`, resolved from the same lifetime-XP level. Session snapshots MUST preserve both at first capture without re-resolving historical levels. All-time presentations SHALL resolve both at generation time. Existing version-1 snapshots without emblems MUST remain readable and MUST NOT be backfilled.

#### Scenario: Progression changes after capture
- **WHEN** a viewer gains XP or the level title/emblem is edited after capture
- **THEN** stored recap title and emblem remain unchanged

#### Scenario: Legacy snapshot
- **WHEN** a stored snapshot has no emblem property
- **THEN** it remains valid and no emblem is inferred from current levels

#### Scenario: All-time recap
- **WHEN** an all-time recap presentation is generated
- **THEN** ranking titles and emblems reflect the levels at generation time

### Requirement: Achievement artwork in session recaps
Session detail and new snapshots SHALL include the optional local icon_asset filename of each eligible achievement. The first capture SHALL freeze that reference. The admin, OBS recap and share image SHALL show available artwork alongside the achievement while preserving the viewer identity.

#### Scenario: Configured icon
- **WHEN** an announced achievement with an icon appears in a captured recap
- **THEN** the captured group carries the local filename and its presentations show the image

#### Scenario: Legacy or missing artwork
- **WHEN** a stored group has no icon or the referenced file is unavailable
- **THEN** the viewer and achievement text remain readable without a broken image or a historical rewrite
