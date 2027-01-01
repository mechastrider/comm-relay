## ADDED Requirements

### Requirement: Portable chat addresses
Character records SHALL carry ordered chat names and their enabled state alongside legacy bindings. Missing address settings SHALL preserve existing settings on update.

#### Scenario: Character transfer
- **WHEN** a character is exported, imported into an empty profile and exported again
- **THEN** the names, enabled state, ID, bindings and media survive while usage counters remain local
