## MODIFIED Requirements

### Requirement: Recap capture is manual, immutable, and session-safe
The system SHALL create at most one recap snapshot for the currently open stream session when the operator confirms Show recap. The request MUST identify the expected current `session_id`; a stale or non-current id MUST fail without capturing or showing anything. Capture and snapshot persistence MUST be atomic. Repeating Show for that session SHALL reuse the stored snapshot. Capturing, showing, hiding, or re-showing a recap MUST NOT end the session, create a session, reset counters, or alter XP, achievements, awards, commands, contracts, or leaderboard visibility.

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
