## MODIFIED Requirements

### Requirement: Message dock provides compact leaderboard controls
`/dock/messages` SHALL retain the message log and add a small pinned operator toolbar above its scrollable message body. The toolbar SHALL show current policy/state and a live countdown for timed state. Under `always`, it SHALL expose one labelled visibility switch whose on state clears the manual hidden override and whose off state hides the board. Under `automatic` and `on_request`, it SHALL expose Show for the configured duration, a pressed-state Pin toggle, and Hide; Show SHALL be disabled while pinned, turning Pin off SHALL Resume policy behavior, and Hide SHALL remain available while pinned. No standalone Auto or Resume control SHALL be shown. The leaderboard controls SHALL be explicitly labelled. Preset activation belongs to Live in the admin and SHALL NOT be offered in the dock. It MUST remain unthemed, keyboard usable, localized in English and Russian, and usable at narrow dock widths without covering the last message.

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

### Requirement: Audience provides a dedicated progression workspace
Audience SHALL expose top-level tabs in the order Viewers, Progression and Archive. Progression SHALL contain Achievements, Levels, and Unlock alerts sections. The tab strip MUST offer overflow through More and keep the active tab visible. Archive MUST NOT reuse the Journal tab or the Viewers Streams column.

#### Scenario: Open progression after greetings shipped
- **WHEN** the operator opens Audience and selects Progression
- **THEN** the progression sections load without leaving Audience

#### Scenario: Narrow window
- **WHEN** all Audience tabs do not fit the available width
- **THEN** More offers hidden tabs while keyboard focus and the selected state remain visible

#### Scenario: Open archive without Recap
- **WHEN** the operator opens Audience and selects Archive
- **THEN** the session list loads in Audience without opening the Recap tab
- **AND** award history remains available in Awards

### Requirement: Audience Archive lists durable stream sessions
Audience Archive SHALL list bounded newest-first session summaries from the same session history as Recap History. Each row SHALL show the stored stream title when one was saved, started time, current or completed marker, captured marker when a recap exists, and viewer/message/XP totals. A session without a title SHALL remain identifiable by its start time. Further pages SHALL load only when the operator requests them. An empty history SHALL show an empty state. Header and tab chrome MUST remain visible while the list body scrolls at constrained desktop heights.

#### Scenario: Review recent streams
- **WHEN** the operator opens Audience Archive with more than one stored session
- **THEN** newest sessions appear first with totals and current/completed/captured markers
- **AND** the Recap tab is not opened

#### Scenario: Paginate archive
- **WHEN** more sessions exist than the first page
- **THEN** Archive shows a control to load the next page and does not auto-fetch further pages

### Requirement: Audience Archive opens a session recap card
Selecting an archive row SHALL open that session's detail with aggregate totals, bounded ranking, eligible achievements, and recap-captured time when a snapshot exists. Sessions without a recap MUST remain reviewable from live aggregates. The card MUST NOT offer Show, Show all-time, or Hide recap. When a stored session snapshot is present, Archive SHALL offer the same Download image action used for a session recap in the Recap tab. When no snapshot is present, Download MUST NOT appear. A Back control SHALL return to the list. Recap tab History SHALL remain available from Live.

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

#### Scenario: Review adjacent sessions in the archive
- **WHEN** an operator moves to the previous or next loaded session
- **THEN** details update in place and the selected row stays marked in the session list

### Requirement: Live offers explicit recap controls
The Live workspace SHALL provide a keyboard-reachable Recap tab separate from New stream. Requesting the session recap SHALL open a confirmation step that identifies the current session, explains that capture is permanent for that session, and states that showing recap will not reset counters. Confirm SHALL send the displayed `session_id`; cancel MUST make no request. While a recap is visible, Live SHALL expose Hide and Show again states without changing alert or leaderboard controls. Conflict and server failures MUST leave the current session and prior visibility unchanged and produce an accessible error.

#### Scenario: Confirm current recap
- **WHEN** the operator reviews the current summary and confirms Show recap
- **THEN** Live reports the recap visible and session counters remain available

#### Scenario: Cancel confirmation
- **WHEN** the operator cancels the recap confirmation
- **THEN** no snapshot or visibility mutation occurs

#### Scenario: Stale session conflict
- **WHEN** confirmation fails because another window started a new session
- **THEN** the tab explains that the session changed and refreshes current data without showing stale results

### Requirement: Live exposes compact session history
The recap tab SHALL include Current stream and History views. History SHALL list bounded newest-first session summaries, show a stored stream title when one was saved, clearly distinguish current and captured sessions, load further pages explicitly, and open a session detail with the title when present, aggregates, bounded ranking, eligible achievements, and recap-captured time when present. Sessions without a recap MUST remain reviewable. Historical details MUST NOT offer an on-air replay action in this change. Header/footer controls SHALL remain visible and the dialog body MUST scroll at constrained desktop heights.

#### Scenario: Review a prior session
- **WHEN** the operator opens a prior session with no recap snapshot
- **THEN** available aggregate history renders and no Show on stream control appears

#### Scenario: Short desktop window
- **WHEN** the session detail exceeds a roughly 700-pixel-high webview
- **THEN** the body scrolls while close/back controls remain reachable

### Requirement: Interactive workspace and OBS decision queue
Interactive SHALL open Chat commands first and also offer Host reactions, Characters, Dictionaries and AI history. Live SHALL host Approvals. Queue and OBS SHALL distinguish host events, viewer speech and direct replies. Speech in Settings SHALL provide moderation, limits, stream context and pause. Its service status row SHALL link to the single provider configuration screen in application Settings. Legacy links SHALL open the corresponding screen.

#### Scenario: Configure providers from Speech in Settings
- **WHEN** an operator follows the provider action beside the service status
- **THEN** application Settings opens its Providers section in the same window and Back returns to Speech in Settings
- **AND** the former Interactive provider URL redirects to that same Providers section

#### Scenario: Commands use the available workspace width
- **WHEN** an operator opens viewer actions via a legacy command link
- **THEN** the catalog and its controls remain reachable at desktop and narrow widths

#### Scenario: Review from OBS
- **WHEN** an actionable message has scrolled out of the OBS messages dock
- **THEN** the queue button opens the operator queue in the same dock and an operator can inspect, approve, reject, cancel, explicitly retry or resume as applicable
- **AND** actions use the same revision and state as the admin queue

#### Scenario: Inline decision in OBS
- **WHEN** a chat line needs speech review
- **THEN** the dock presents the character, speech and review reason with immediate approve and reject actions for that revision
- **AND** a successful decision collapses the review in place, preserving the original line across tab switches
- **AND** failure keeps the available context and offers local recovery without automatically submitting another decision

#### Scenario: Finish from the queue
- **WHEN** the operator approves or rejects from the Approvals tab
- **THEN** the dock returns focus to Messages after success and refreshes the count

#### Scenario: Inspect AI history
- **WHEN** the operator selects a filtered entry with time, type, character, viewer, excerpt and state where available
- **THEN** the admin displays the original and prepared content, available audit and recovery in the adjacent inspector or the compact detail view
- **AND** previous and next select adjacent filtered entries without adding history steps or replaying speech

### Requirement: Pult navigation and legacy addresses
The admin SHALL support Back and Forward controls and Alt+Left/Right for route history. Entering a different workspace SHALL recall its last route in this session. Choosing the active workspace again SHALL open its starting route. Direct links SHALL take precedence. Saved character profiles and Studio surfaces SHALL be navigable destinations. Switching sections inside a character MUST NOT add a history step. Editor field input, catalog selection, filtering and resizing MUST NOT push routes.

#### Scenario: Return to an editor
- **WHEN** an operator leaves a catalog and returns in the same admin session
- **THEN** its search and selected saved record are restored when available

#### Scenario: Follow old bookmarks
- **WHEN** an operator opens a former Audience awards, history or commands link, Interactive viewer actions, queue, speech or provider link
- **THEN** the corresponding award catalog, award history, commands, approvals or settings page opens without an extra redirect step in history

### Requirement: Pult draft boundaries
Commands, awards, characters, host reactions, viewer identity edits, progression, editable Settings leaves and individual dictionaries with their articles SHALL guard unsaved input. Settings SHALL offer a searchable hierarchy. Saving a leaf MUST preserve unrelated settings, including other platforms and the other provider. Navigation MUST NOT implicitly submit a draft. Explicit cancellation with unsaved edits SHALL require confirmation.

#### Scenario: Change selection or leave with a draft
- **WHEN** a different record, dictionary, settings page or route would replace a changed draft
- **THEN** the operator can stay, discard and continue, or save and continue
- **AND** failure keeps the draft on screen with actionable feedback and permits retry

#### Scenario: Close with unsaved edits
- **WHEN** the operator attempts to reload or close during editing
- **THEN** the browser requests its native unload warning where supported and the desktop shell asks for explicit confirmation on window close
- **AND** the desktop bridge receives only pending state and a language flag, never draft content

#### Scenario: Removing content from a dictionary
- **WHEN** the operator confirms removal of a dictionary or an article
- **THEN** the removal is staged until Save and the operator can still cancel the draft

#### Scenario: Clearing AI history
- **WHEN** the operator chooses to clear completed entries
- **THEN** cancellation makes no request and explicit confirmation clears only completed history

#### Scenario: Leave Studio with an unpublished draft
- **WHEN** an operator changes workspace while an appearance draft is pending
- **THEN** they can stay, explicitly discard, or publish and leave after success
- **AND** changing surfaces within Studio keeps the same unpublished draft without activating a preset

## ADDED Requirements

### Requirement: Dock keeps chat as its primary workspace
`/dock/messages` SHALL show a compact live list, restore up to 100 recent messages, preserve manual scroll position near the threshold, and reconnect on WebSocket drop (backoff 500 ms to 10 s). The dock MUST NOT be required on the program overlay URL. Restored command lines SHALL include accepted or frozen outcome chrome when the process still holds that outcome.

#### Scenario: Dock reload
- **WHEN** the dock page loads with history available
- **THEN** up to 100 recent messages are shown and new `/ws` messages append

#### Scenario: Dock reload restores frozen command
- **WHEN** the dock reloads while a command cooldown is still active in the same process
- **THEN** the matching recent command line shows frozen chrome and remaining time

#### Scenario: Short live tasks
- **WHEN** an operator switches between Messages, Tasks and Approvals in the compact top strip
- **THEN** the dock keeps the message log, manual reading position and in-progress task available on return
- **AND** the queue count, visibility filter and speech stop remain reachable without changing workspace in the application

### Requirement: Recap tab switches session and all-time windows
The Recap tab Current stream view SHALL offer a keyboard-reachable window switch between session recap and all-time status. Choosing session SHALL use the existing Show recap confirmation and capture rules. Choosing all-time SHALL show all-time on `/overlay/recap` without a capture confirmation and MUST NOT claim that a snapshot was stored. While recap is visible, switching windows MUST NOT start a new stream. History view MUST NOT gain an on-air all-time replay action.

#### Scenario: Show all-time from an uncaptured session
- **WHEN** Current stream has no snapshot and the operator selects all-time and shows it
- **THEN** overlay becomes visible with all-time status
- **AND** the recap view still reports that this session has no stored recap

#### Scenario: Capture confirmation is session-only
- **WHEN** the operator shows the session window for the first time
- **THEN** the existing permanence confirmation still appears
- **AND** showing all-time does not open that confirmation

### Requirement: Recap tab can download an opaque share image
The Recap tab SHALL download an opaque 16:9 PNG from the stored session snapshot or current all-time presentation, according to the selected window. It MUST NOT capture the transparent OBS source. Failure MUST preserve visibility and stored snapshots and report an accessible error. The dock MUST NOT gain download or recap-window controls.

#### Scenario: Download session card after capture
- **WHEN** a session snapshot exists, the recap view window is session, and the operator downloads the image
- **THEN** a PNG file is saved
- **AND** every pixel of the card background is opaque

#### Scenario: Download all-time without capture
- **WHEN** no session snapshot exists, the recap view window is all-time, and the operator downloads the image
- **THEN** a PNG file is saved from current all-time totals and ranking
- **AND** no `stream_recaps` row is created

#### Scenario: Download unavailable for session before capture
- **WHEN** the recap view window is session and no snapshot is stored
- **THEN** Download image is unavailable or explains that the session recap has not been captured
- **AND** all-time download remains available

### Requirement: Character cards open a shared editable profile
Interactive Characters SHALL open a searchable gallery with portrait, name, role, command bindings and missing-setup hints. Selecting a card SHALL open an editable profile with a compact identity and sections for Basics, Personality, Voice, Images, Knowledge, Usage and Testing. One draft spans the sections. Knowledge SHALL link to the shared dictionaries. The editor SHALL accept portrait uploads, assign image identifiers automatically, and preserve deletion constraints and section-scoped saves.

#### Scenario: Gallery spacing follows the scroll area
- **WHEN** the operator browses or filters the character gallery
- **THEN** the header, search and cards have equal side insets within the gallery's usable width whether the scrollbar is visible or hidden
- **AND** overflowing content remains scrollable

#### Scenario: Inspect and edit
- **WHEN** an operator selects a gallery card
- **THEN** the selected character enters editing and the remaining characters remain unchanged
- **AND** saving keeps the current section while cancellation discards the draft only after a dirty confirmation

#### Scenario: Accessible recovery
- **WHEN** validation fails in an editor section
- **THEN** the applicable section opens when identified and an associated error or error summary receives focus
- **AND** keyboard navigation, focus return, narrow layout and reachable save actions are preserved

#### Scenario: Local preview and OBS isolation
- **WHEN** the operator confirms a paid test of a saved character
- **THEN** the detail shows loading, a verified reply or moderation result, selected artwork and locally playable audio, or an actionable error
- **AND** no live alert or review item appears in the existing OBS messages dock or overlay
- **AND** existing live review context and approve/reject/cancel recovery remain unchanged

## REMOVED Requirements

### Requirement: Dock is a messages-only live log
**Reason**: The former presentation has been superseded by the Pult workspace layout.

**Migration**: See Dock keeps chat as its primary workspace. Existing data and entry URLs remain valid.

### Requirement: Recap dialog switches session and all-time windows
**Reason**: The former presentation has been superseded by the Pult workspace layout.

**Migration**: See Recap tab switches session and all-time windows. Existing data and entry URLs remain valid.

### Requirement: Recap dialog can download an opaque share image
**Reason**: The former presentation has been superseded by the Pult workspace layout.

**Migration**: See Recap tab can download an opaque share image. Existing data and entry URLs remain valid.

### Requirement: Character browsing is separate from editing
**Reason**: The former presentation has been superseded by the Pult workspace layout.

**Migration**: See Character cards open a shared editable profile. Existing data and entry URLs remain valid.
