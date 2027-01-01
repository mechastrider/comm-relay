## Purpose

Keep timing accessible throughout the show.

## ADDED Requirements

### Requirement: New stream timer setup
Every New stream dialog SHALL offer remembered enablement and duration alongside the optional title.

#### Scenario: Configure
- **WHEN** the operator enables the timer
- **THEN** five-minute controls and a local estimated finish appear
- **AND** confirmation starts the countdown with the new session

#### Scenario: Cancel
- **WHEN** the operator dismisses a draft
- **THEN** current timing and remembered choices remain unchanged

### Requirement: Private countdown presentation
The app header across workspaces and pinned messages dock header across tabs SHALL show the same signed HH:MM:SS separately from leaderboard timing. No viewer overlay, sound or automatic stream action SHALL result.

#### Scenario: Escalation
- **WHEN** remaining time crosses 30, 15 and 5 minutes
- **THEN** muted digits turn yellow, orange and red respectively at the inclusive thresholds
- **AND** an accessible urgency description accompanies color

#### Scenario: Overtime
- **WHEN** the display reaches 00:00:00
- **THEN** a red background emphasizes expiry and the next second reads −00:00:01
- **AND** the elapsed overrun continues without wrapping at midnight

### Requirement: Live controls on both surfaces
Both surfaces SHALL offer keyboard-accessible timer actions with local feedback and recovery.

#### Scenario: Disabled
- **WHEN** the timer is off
- **THEN** digits disappear and a labeled timer action remains discoverable for midstream start

#### Scenario: Decide in OBS
- **WHEN** the operator opens the timer in a narrow OBS dock
- **THEN** start time, base duration, planned finish, elapsed time and remaining time or overtime are available
- **AND** the operator can add 5, 15 or 30 minutes, edit duration or switch off and see the confirmed result without opening admin

#### Scenario: Failed change
- **WHEN** an action fails or conflicts
- **THEN** show an inline error, refresh current state and allow deliberate retry without replaying the action
