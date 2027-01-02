## ADDED Requirements

### Requirement: Traceable voice admission
The v1 API SHALL distinguish independent voice pauses from general AI pauses and record decisions in the normal session log.

#### Scenario: Overlapping restrictions
- **WHEN** a client checks status or sends a fresh valid address
- **THEN** disabled integration wins with 403 integration_disabled, followed in order by external_paused, paused and scene_busy (playing, waiting, paused or transition)
- **AND** these temporary blocks return 200 with ready false and matching state on status and 409 with matching code on address
- **AND** discussion or a closed scene permits an otherwise eligible request

#### Scenario: Local control
- **WHEN** the operator changes the temporary voice pause in Live with OBS closed or via the equivalent messages dock shortcut
- **THEN** both surfaces share the confirmed state and allow retry on failure
- **AND** the session records source, old and new pause, resulting state and active phase even if another pause remains
- **AND** status polls and unchanged writes are silent, viewer admission is unaffected and rejected speech is never replayed automatically

#### Scenario: Retry after a scene
- **WHEN** playback ends and the client retries a refused address with a new ID and repeats the accepted request
- **THEN** scene, AI pause and integration changes are traceable and only one job exists
- **AND** each address POST has one accepted, duplicate or rejected outcome with HTTP status, available validated IDs, job ID for success or duplicate, refusal code, applicable retry delay and decision-time phase
- **AND** credentials, raw inputs and speech are excluded even on early rejection
