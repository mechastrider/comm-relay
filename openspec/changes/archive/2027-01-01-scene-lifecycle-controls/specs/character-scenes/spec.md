## ADDED Requirements

### Requirement: Scene lifecycle controls
The system SHALL require a choice to drain or cancel outstanding work on close, replacement and reset. Distinguish viewer restrictions, closing and script occupancy.

#### Scenario: Live stream
- **WHEN** the operator chooses to wait with pending reviews
- **THEN** the dock keeps review actions available, blocks new admissions and performs the transition after resolution and playback

#### Scenario: Recovery and isolation
- **WHEN** a stale dock closes a scene after a new question arrived
- **THEN** the action conflicts without losing the question and the dock refreshes counts before retry
