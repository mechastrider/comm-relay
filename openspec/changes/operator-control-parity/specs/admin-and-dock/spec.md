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
