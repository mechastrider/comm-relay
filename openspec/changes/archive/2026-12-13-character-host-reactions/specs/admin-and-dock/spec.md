## MODIFIED Requirements

### Requirement: Interactive hosts commands and Audience hosts awards
Interactive Reactions SHALL group viewer actions separately from host reactions. Audience SHALL continue to offer Awards. Viewer actions SHALL retain their trigger, aliases, enabled state, cooldowns and action-specific settings.

#### Scenario: Open commands
- **WHEN** the operator opens Interactive Commands
- **THEN** the Viewer actions group lists social and leaderboard commands

#### Scenario: Edit aliases
- **WHEN** an operator edits a viewer action
- **THEN** aliases can be added or cleared in its editor

### Requirement: Interactive workspace and OBS decision queue
Interactive SHALL open Characters first. Reactions SHALL separate fixed host events from viewer actions. Queue and OBS SHALL distinguish host events, viewer speech and direct replies. Interactive Settings SHALL provide moderation, limits, stream context and pause. Its service status row SHALL link to the single provider configuration screen in application Settings. Legacy links SHALL open the corresponding screen.

#### Scenario: Configure providers from Interactive Settings
- **WHEN** an operator follows the provider action beside the service status
- **THEN** application Settings opens its Providers section in the same window and Back returns to Interactive Settings
- **AND** the former Interactive provider URL redirects to that same Providers section

#### Scenario: Commands use the available workspace width
- **WHEN** an operator opens viewer actions via a legacy command link
- **THEN** the catalog and its controls remain reachable at desktop and narrow widths

#### Scenario: Review from OBS
- **WHEN** an actionable message has scrolled out of the OBS messages dock
- **THEN** the queue button opens the operator queue in the same dock and an operator can inspect, approve, reject, cancel, explicitly retry or resume as applicable
- **AND** actions use the same revision and state as the admin queue

### Requirement: Audience provides a dedicated progression workspace
Audience SHALL expose top-level tabs in the order Viewers, Archive, Journal, Progression, and Awards. Progression SHALL contain Achievements, Levels, and Unlock alerts sections. The tab strip MUST scroll horizontally at constrained widths and bring the selected tab into view without wrapping or clipping its accessible label. Archive MUST NOT reuse the Journal tab or the Viewers Streams column.

#### Scenario: Open progression after greetings shipped
- **WHEN** the operator opens Audience and selects Progression
- **THEN** the progression sections load without leaving Audience

#### Scenario: Narrow window
- **WHEN** all Audience tabs do not fit the available width
- **THEN** the strip scrolls horizontally and keyboard focus plus selected state remain visible

#### Scenario: Open archive without Recap
- **WHEN** the operator opens Audience and selects Archive
- **THEN** the session list loads in Audience without opening the Recap dialog
- **AND** Journal remains a separate award-history tab

## REMOVED Requirements

### Requirement: Audience contains a dedicated Greetings catalog
**Reason**: Reactions and character previews replace the legacy static greeting editor.
**Migration**: Open Interactive Reactions to configure the host instruction and Characters to rehearse.

### Requirement: Greeting editor mirrors alert-command presentation controls
**Reason**: Reactions and character previews replace the legacy static greeting editor.
**Migration**: Open Interactive Reactions to configure the host instruction and Characters to rehearse.

### Requirement: Template variables are discoverable and bounded
**Reason**: Reactions and character previews replace the legacy static greeting editor.
**Migration**: Open Interactive Reactions to configure the host instruction and Characters to rehearse.

### Requirement: Test uses the isolated alert test audience
**Reason**: Reactions and character previews replace the legacy static greeting editor.
**Migration**: Open Interactive Reactions to configure the host instruction and Characters to rehearse.

### Requirement: Character browsing is separate from editing
Interactive Characters SHALL open a searchable gallery with portrait, name, role, command bindings and missing-setup hints. Selecting a card SHALL open a read-only detail view with local preview and collapsible summaries. Editing SHALL be explicit, with basic fields initially open and behavior, image variants and technical identifiers disclosed separately. The editor SHALL accept portrait uploads, assign image identifiers automatically, and preserve deletion constraints and section-scoped saves.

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
