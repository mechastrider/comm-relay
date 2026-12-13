# Stream countdown timer

## Purpose

Give the operator a private time budget tied to the current stream.

## Requirements

### Requirement: Remembered stream duration
The profile SHALL remember the last confirmed enabled state and base duration in positive five-minute increments. Each actual session transition MUST replace the preceding timer.

#### Scenario: First use
- **WHEN** a fresh or upgraded profile opens New stream
- **THEN** the timer is off with 120 minutes available

#### Scenario: Automatic start
- **WHEN** the first eligible activity starts a new session with 90 minutes enabled
- **THEN** the deadline is 90 minutes after that session start
- **AND** subsequent activity in that session leaves it unchanged

#### Scenario: Disabled start
- **WHEN** the operator turns the timer off and the next stream starts manually or automatically
- **THEN** there is no countdown
- **AND** the last duration remains available

### Requirement: Live timing
A live timer action MUST preserve the session, title, statistics and recap. Only explicit duration changes SHALL update the remembered duration.

#### Scenario: Late start
- **WHEN** the operator enables 60 minutes at 20:10 during a stream
- **THEN** the deadline becomes 21:10 and the preference becomes enabled

#### Scenario: Extend during overtime
- **WHEN** a 120-minute timer is 7 minutes and 32 seconds overdue and the operator adds 15 minutes
- **THEN** 7 minutes and 28 seconds remain
- **AND** the next stream still defaults to 120 minutes

#### Scenario: Edit total
- **WHEN** a timer started at 20:10 is edited to 90 minutes after a temporary extension
- **THEN** the new deadline is 21:40 and the next base duration is 90 minutes

#### Scenario: Recovery
- **WHEN** CommRelay or OBS reopens the same session after its deadline
- **THEN** the original deadline survives and overtime includes downtime
