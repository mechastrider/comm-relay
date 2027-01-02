# external-character-dialogue Specification

## Purpose

Let the streamer address characters through a trusted local client and control spoken replies from CommRelay during a broadcast.

## Requirements

### Requirement: Local dialogue API
CommRelay SHALL restrict status, catalogue and address to enabled loopback clients with the current bearer credential, and keep the credential private.
#### Scenario: Copy and dismiss a generated key
- **WHEN** an operator generates a key in Speech settings
- **THEN** they can copy it with feedback or select it manually after a clipboard failure
- **AND** hiding it removes the value from the form and focuses the shared replacement action without revoking access
- **AND** reopening settings shows saved status without returning the secret
#### Scenario: Lost response
- **WHEN** a client repeats an accepted address within seven days
- **THEN** it receives the original job ID without another paid call, or conflict if the target or text changed
#### Scenario: Discover cast
- **WHEN** an enabled character changes voice names
- **THEN** status and catalogue expose a matching new revision and omit private descriptions

### Requirement: Streamer dialogue
The system SHALL prioritize waiting streamer replies without interrupting active work or affecting viewer progression, intervals or dialogue.
#### Scenario: Address a character
- **WHEN** a streamer asks a follow-up
- **THEN** generation uses their session history with this character, streamer role and relationship, and eligible recent cross-platform chat only if enabled
- **AND** only the answer is voiced in OBS and app monitoring, respecting pause and visibility settings
#### Scenario: Operate with OBS closed
- **WHEN** the operator enables external dialogue in Settings → Speech and opens Live
- **THEN** the operator can inspect pending requests and pause or resume new voice requests independently of the AI queue
- **AND** Live → Approvals shows the input and proposed reply for review, with approval, rejection and error recovery
- **AND** the app and the messages dock reflect the same request state when both are open
#### Scenario: Live operator
- **WHEN** the operator opens the messages dock
- **THEN** they can pause new external requests independently, inspect pending input and candidate, approve or reject and see confirmation or recover from failure

### Requirement: Portable settings
Character packs SHALL carry voice names, permission and relationship without enabling the profile integration.
#### Scenario: Older character
- **WHEN** an imported character has no external block
- **THEN** existing external settings survive and new characters default to unavailable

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
