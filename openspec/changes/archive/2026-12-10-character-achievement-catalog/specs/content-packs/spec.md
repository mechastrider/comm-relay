## ADDED Requirements

### Requirement: Portable character achievements and icons
Achievements SHALL carry optional icon media, rule subjects and stable IDs through both Settings and CLI transfer. An absent icon field in an incoming record MUST preserve existing local artwork when that record is applied.

#### Scenario: Restore character achievement artwork
- **WHEN** a streamer exports a rule specific to a character and imports it into a fresh profile
- **THEN** the character dependency and both records' media travel with the rule by default
- **AND** a subsequent export preserves the same IDs and artwork without exporting viewer activity

#### Scenario: Transfer an any-character rule
- **WHEN** the rule has an empty character subject
- **THEN** no character definition is required
