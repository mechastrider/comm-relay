## MODIFIED Requirements

### Requirement: New production clients receive a visibility snapshot
After a production `/ws` client connects, the server SHALL send the current visibility frame through the normal bounded client queue.

#### Scenario: Connect while pinned
- **WHEN** a production client connects while state is pinned
- **THEN** it receives pinned visible state without waiting for another control action

### Requirement: New production clients receive current recap state
Every newly connected production `/ws` client SHALL receive the current recap state through its bounded client queue. A reconnect while the session window is visible SHALL receive the same stored snapshot. A reconnect while the all-time window is visible SHALL receive the same last-presented `all_time` payload. Startup after a process restart SHALL report hidden.

#### Scenario: Recap overlay reconnects
- **WHEN** the recap Browser Source reconnects while a recap remains visible
- **THEN** it receives visible state with the unchanged snapshot without another operator action

#### Scenario: Recap overlay reconnects on all-time
- **WHEN** the recap Browser Source reconnects while all-time remains visible
- **THEN** it receives visible state with `window` `all` and the unchanged last all-time presentation

### Requirement: Recap state names the visible window
Visible `stream_recap_state` frames SHALL include `window` `session` or `all`. Hidden frames SHALL set `visible` false, `window` null, `snapshot` null, and `all_time` null. When `window` is `session`, `snapshot` SHALL be the stored session recap and `all_time` SHALL be null. When `window` is `all`, `all_time` SHALL be the bounded all-time presentation and `snapshot` SHALL be null. Clients that ignore `window` and `all_time` MUST continue processing known frames.

#### Scenario: Show all-time
- **WHEN** all-time becomes visible
- **THEN** production clients receive `visible` true, `window` `all`, `all_time` present, and `snapshot` null

#### Scenario: Switch back to session
- **WHEN** the operator shows the stored session recap after all-time
- **THEN** production clients receive `visible` true, `window` `session`, and that exact snapshot
- **AND** `all_time` is null

## REMOVED Requirements

### Requirement: Debug clients use a dedicated WebSocket route
**Reason**: Dedicated debug delivery has been retired.
**Migration**: Use ordinary OBS URLs with `-simulate` or the local draft preview.

### Requirement: Debug reset is a generic surface event
**Reason**: Dedicated debug delivery has been retired.
**Migration**: Use ordinary OBS URLs with `-simulate` or the local draft preview.
