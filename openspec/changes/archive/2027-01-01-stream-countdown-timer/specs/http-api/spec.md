## Purpose

Expose the current stream timer to local operator clients.

## ADDED Requirements

### Requirement: Optional timer at session start
POST /api/sessions/start SHALL accept an optional timer object with enabled and duration_minutes alongside title. Invalid input MUST leave the session and preferences intact.

#### Scenario: Legacy client
- **WHEN** the request is empty or title-only
- **THEN** saved timer choices apply and the existing start response is preserved

#### Scenario: Invalid duration
- **WHEN** a supplied duration is nonpositive, fractional or not divisible by five
- **THEN** return HTTP 400 before session transition

### Requirement: Timer actions
GET /api/sessions/timer SHALL return session_id, revision, enabled, duration_minutes, started_at and deadline_at with nullable RFC3339 timestamps when off. POST /api/sessions/timer SHALL require matching session_id and revision and return the committed snapshot.

#### Scenario: Update
- **WHEN** action is start or set_duration with valid duration_minutes, extend with minutes of 5, 15 or 30, or disable, in an applicable state
- **THEN** the current timer changes once and revision advances

#### Scenario: Stale edit
- **WHEN** another action or stream transition supersedes the supplied snapshot
- **THEN** return HTTP 409 without applying the action

#### Scenario: Invalid action
- **WHEN** an unknown action, malformed payload or unsupported extension is submitted
- **THEN** return HTTP 400 without mutation
