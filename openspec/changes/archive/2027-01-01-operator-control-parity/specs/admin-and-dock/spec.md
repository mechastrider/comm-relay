## ADDED Requirements

### Requirement: In-app live operation

Every dock action SHALL be accessible through normal app navigation with OBS closed. Shared controls SHALL reflect server state, expose failures and allow recovery.

#### Scenario: Conduct a scene
- **WHEN** an operator selects Scenes → Live
- **THEN** they can inspect readiness, start or open, navigate cues, pause, resume, discuss, manage viewer questions, repeat, advance, reset and close with the same pending reply and conflict safeguards as the dock

#### Scenario: Control the leaderboard and objective
- **WHEN** an operator opens Live → Leaderboard
- **THEN** they can inspect visibility, show temporarily, pin, resume policy or hide as allowed by policy and toggle visibility in always mode
- **AND** during a task they can select its objective or the ranking here and in Live → Tasks without changing visibility

#### Scenario: Pause voice requests
- **WHEN** external voice requests are enabled
- **THEN** Live exposes pause and resume for these requests independently of the AI queue

#### Scenario: Switch surfaces
- **WHEN** an operator uses either the dock or the app
- **THEN** the other surface reflects the resulting state without a page reload

#### Scenario: Prepare the first scene
- **WHEN** the operator opens Scenes without any episodes
- **THEN** the tree omits search and the editor explains how to add scenes without duplicating the list message
- **AND** Live points to Episodes and distinguishes creating the first episode from adding a scene to an existing one
- **AND** when episodes exist, search remains available even if the current filter matches nothing

#### Scenario: Follow the script from the app
- **WHEN** an operator opens Scenes → Live with saved episodes and at least 660 CSS pixels of workspace width
- **THEN** a resizable episode tree shows search, scene readiness and the active scene beside the live controls
- **AND** before launch the operator can review the description, cast and ordered script
- **AND** during playback the current cue, next cue, script position and progress follow the active scene while transport remains reachable
- **AND** waiting for the streamer offers a labeled Continue action

#### Scenario: Operate a narrow scene workspace
- **WHEN** the workspace has less than 660 CSS pixels
- **THEN** the operator can switch between list and detail without stopping the scene
- **AND** app controls use standard admin targets of at least 38px on desktop and 44px on narrow screens while the dock retains its compact layout
