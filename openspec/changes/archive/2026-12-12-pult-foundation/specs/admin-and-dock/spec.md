## MODIFIED Requirements

### Requirement: Viewer reward terminology
The Live contract tab SHALL be labelled “Задания” in Russian and “Tasks” in English. Reward grants and their history MUST remain distinct from the task workflow. Existing API paths, identifiers, reward history, and settlement behavior MUST remain compatible.

#### Scenario: Open the reward workspace
- **WHEN** the operator opens Live in either supported locale
- **THEN** the Tasks tab opens the existing contract workflow
- **AND** announcing, awarding, repeating, and closing a reward retain their existing behavior

### Requirement: Admin console manages live operation, audience, OBS setup, and settings
The admin page at `/` SHALL provide persistent workspaces named Live, Audience, Awards, Interactive, Studio, Settings, and About. Live SHALL contain current operational status and switchable Messages, Tasks, Approvals, Recap, Events, Leaderboard and Statistics views, including the hot active-preset control. Audience SHALL provide the implemented viewer search, detail, merge, leaderboard, and stream-session workflows. Awards SHALL provide award types and grant history. Studio SHALL provide a surface-centric preview and appearance editor, Publish for overlay drafts, and Add to OBS for OBS source URLs including `/overlay/alert` and `/dock/messages`. Settings SHALL provide Twitch, YouTube, VK, network proxy, interface language, message sound, `hide_command_messages`, `hide_command_cooldown_overlay`, `streamer_display_name`, activity XP settings, diagnostics and implemented data-management controls. About SHALL contain application information.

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
- **THEN** the session list loads in Audience without opening the Recap dialog
- **AND** award history remains available in Awards

### Requirement: Live Events navigation
Live SHALL provide an Events tab after Recap using the existing keyboard-accessible tab navigation. Events SHALL follow the live-events capability, including current-session filtering, durable reads and stable history browsing. The existing OBS dock MUST retain its messages view without a new mode or route.

#### Scenario: Switch between chat and events
- **WHEN** the operator opens Events and returns to Messages
- **THEN** the event journal appears separately and does not insert event rows into chat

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

## ADDED Requirements

### Requirement: Awards includes a global reward-history view
Awards SHALL show reward history after award types. The tab SHALL show a localized table of award time, viewer, reward name, and points in newest-first order. A labeled, searchable viewer choice SHALL filter the journal through the selected canonical viewer id, expose an explicit clear action that restores all viewers, and distinguish viewers whose display names match. Activating a viewer name in a journal entry SHALL apply the same filter. At narrow widths, the same semantic table SHALL present each entry as a stacked event row without horizontal scrolling while retaining its accessible column headings. It SHALL load fresh data when opened and provide explicit Refresh, loading, empty, error with Retry, and Load more states. Load more MUST append older entries without removing already rendered rows.

#### Scenario: Open Journal
- **WHEN** the operator opens the award history tab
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

### Requirement: Interactive hosts commands and Awards hosts award types
Interactive SHALL separate Chat commands from Host reactions. Awards SHALL open the award catalog first. Viewer actions SHALL retain their trigger, aliases, enabled state, cooldowns and action-specific settings.

#### Scenario: Open commands
- **WHEN** the operator opens Interactive Commands
- **THEN** the command catalog lists social and leaderboard commands

#### Scenario: Edit aliases
- **WHEN** an operator edits a viewer action
- **THEN** aliases can be added or cleared in its editor

### Requirement: Pult navigation and legacy addresses
The admin SHALL support Back and Forward controls and Alt+Left/Right for route history. Entering a different workspace SHALL recall its last route in this session. Choosing the active workspace again SHALL open its starting route. Direct links SHALL take precedence. Editor field input, catalog selection, filtering and resizing MUST NOT push routes.

#### Scenario: Return to an editor
- **WHEN** an operator leaves a catalog and returns in the same admin session
- **THEN** its search and selected saved record are restored when available

#### Scenario: Follow old bookmarks
- **WHEN** an operator opens a former Audience awards, history or commands link, Interactive viewer actions, queue, speech or provider link
- **THEN** the corresponding award catalog, award history, commands, approvals or settings page opens without an extra redirect step in history

### Requirement: Pult draft boundaries
Command and award editors, editable Settings leaves and individual dictionaries with their articles SHALL guard unsaved input. Settings SHALL offer a searchable hierarchy. Saving a leaf MUST preserve unrelated settings, including other platforms and the other provider. Navigation MUST NOT implicitly submit a draft. Explicit cancellation with unsaved edits SHALL require confirmation.

#### Scenario: Change selection or leave with a draft
- **WHEN** a different record, dictionary, settings page or route would replace a changed draft
- **THEN** the operator can stay, discard and continue, or save and continue
- **AND** failure keeps the draft on screen with actionable feedback and permits retry

#### Scenario: Close with unsaved edits
- **WHEN** the operator attempts to reload or close during editing
- **THEN** the browser requests its native unload warning where supported and the desktop shell asks for explicit confirmation on window close
- **AND** the desktop bridge receives only pending state and a language flag, never draft content

## REMOVED Requirements

### Requirement: Audience includes a global reward-history view
**Reason**: Award history has moved from Audience to Awards.
**Migration**: The old Audience history link redirects to Awards history.

### Requirement: Interactive hosts commands and Audience hosts awards
**Reason**: Awards now has its own workspace.
**Migration**: Follow the preserved catalog and history redirects.
