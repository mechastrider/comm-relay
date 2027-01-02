## ADDED Requirements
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
#### Scenario: Live operator
- **WHEN** the operator opens the messages dock
- **THEN** they can pause new external requests independently, inspect pending input and candidate, approve or reject and see confirmation or recover from failure

### Requirement: Portable settings
Character packs SHALL carry voice names, permission and relationship without enabling the profile integration.
#### Scenario: Older character
- **WHEN** an imported character has no external block
- **THEN** existing external settings survive and new characters default to unavailable
