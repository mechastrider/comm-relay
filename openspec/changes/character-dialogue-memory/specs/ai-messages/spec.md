## ADDED Requirements

### Requirement: Addressed dialogue memory
The system SHALL include up to three prior dispatched exchanges for the same stable viewer, character ID and stream session in preparation and independent verification. It SHALL preserve chronological order and remove oldest whole pairs to respect an estimated 1,500-token budget.

#### Scenario: Viewer follows up through an alias
- **WHEN** a viewer addresses the same character through another trigger during the stream
- **THEN** the request includes the viewer's eligible earlier exchanges and the job records the exact selection

#### Scenario: Session changes or history is cleared
- **WHEN** the operator starts a new stream or clears completed history
- **THEN** subsequent requests exclude the previous conversation, while restarting within the same stream preserves retained exchanges

### Requirement: Private job inspection
The operator SHALL be able to inspect historical context and call metrics in job details. Recording of provider request bodies SHALL require explicit activation, reset on restart, expire after 24 hours and omit HTTP credentials and binary audio.

#### Scenario: Review in the OBS Messages dock
- **WHEN** the operator opens a pending job in the dock
- **THEN** the immutable conversation and candidate are available before approval or rejection, with existing status and failure recovery

#### Scenario: Inspect paid calls
- **WHEN** the operator opens a recorded job in admin history
- **THEN** provider calls display their stage, model, timing, outcome, available usage and captured bodies without repeating paid work
