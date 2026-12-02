## ADDED Requirements

### Requirement: Built-in speech readiness and persistent stop
Commands SHALL list built-in !m and its readiness. Paid admission requires configured providers and eligible media. Incomplete setup SHALL allow unrelated saves. Existing m conflicts keep their route until renamed, and new conflicts MUST be rejected. Stop SHALL persist and cancel pending work and playback while retaining character bindings. Resume SHALL validate readiness.

#### Scenario: Stop across restart
- **WHEN** the operator stops speech in admin or the OBS dock and restarts
- **THEN** new AI requests remain stopped until explicit resume
- **AND** canceled jobs and playback do not replay

### Requirement: Attributed banners and public request lifecycle
AI banners SHALL identify the viewer and speaker, showing the quote alongside the named response for replies. Public chat SHALL show one lifecycle row independent of command hiding. Pending and rejected rows SHALL hide unchecked text. Approved viewer text SHALL survive TTS failure and history restoration. Rejections and errors SHALL have distinct text and styling. Operators retain original text and recovery actions.

#### Scenario: Moderation then synthesis failure
- **WHEN** a request passes moderation but synthesis fails
- **THEN** public chat shows the approved viewer text and a synthesis failure indicator
- **AND** a rejected request instead shows only a rejection indicator

#### Scenario: Reload after a character reply
- **WHEN** chat restores a completed addressed request
- **THEN** its row contains the approved viewer address, not the character response

#### Scenario: Status arrives out of order
- **WHEN** a status precedes its source message or repeats
- **THEN** one row is updated without duplicate final delivery or TTL extension

### Requirement: Configurable time to read voiced banners
The operator SHALL be able to set a shared 0–60 second hold for viewer speech and character reply banners in Interactive → Speech. Missing configuration defaults to four seconds.

#### Scenario: Character finishes speaking
- **WHEN** a two-second reply is dispatched with a seven-second hold
- **THEN** the banner timer runs for nine seconds and audio starts immediately

### Requirement: Explain AI admission refusals
Viewer chat and operator message rows SHALL distinguish a viewer cooldown, a shared interval, a full queue and provider backoff. Admission refusals SHALL produce an ordinary-level log with a bounded cause and the remaining wait when known. Logs SHALL exclude viewer names, request text, credentials and raw provider errors.

#### Scenario: Long status in an operator message row
- **WHEN** an AI message in the app or OBS dock has a long status
- **THEN** the complete status wraps below the message text, independently of the author and action controls

#### Scenario: Diagnose a refusal from the OBS messages dock
- **WHEN** another viewer submits a request during the shared interval
- **THEN** the dock and viewer chat identify the shared interval
- **AND** the session log identifies the message and remaining wait without debug mode
