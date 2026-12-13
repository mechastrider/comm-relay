## Purpose

Synchronize timer changes without broadcasting clock ticks.

## ADDED Requirements

### Requirement: Timer invalidation
The server SHALL emit a stream_timer_changed event on /ws after committed timer actions and session transitions. Clients SHALL read current state on connection and invalidation.

#### Scenario: Other surface extends
- **WHEN** the dock adds time
- **THEN** admin refreshes the deadline without per-second server traffic

#### Scenario: Disconnected dock
- **WHEN** the dock loses its connection
- **THEN** it extrapolates from its last deadline and indicates stale state
- **AND** on reconnect it retrieves the latest snapshot even if a transition was missed
