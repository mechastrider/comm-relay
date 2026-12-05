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
Interactive SHALL open Characters first. Reactions SHALL separate fixed host events from viewer actions. Queue and OBS SHALL distinguish host events, viewer speech and direct replies. Settings SHALL provide provider setup, moderation, limits, stream context and pause. Legacy links SHALL open the corresponding screen.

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
