## ADDED Requirements

### Requirement: Scoped interactive settings saves
POST /api/config/update SHALL accept ai_section values providers, characters, speech, commands and stop. It SHALL merge the chosen section against current settings while holding the configuration mutation lock. The full-config operation remains available when the query parameter is omitted.

#### Scenario: Concurrent editor saves
- **WHEN** a stale provider editor saves after a character was added
- **THEN** the persisted configuration includes the new provider profile and the new character
