## ADDED Requirements

### Requirement: Progression editor focus and threshold recovery
The admin SHALL focus the name when opening a new level or achievement without stealing focus from subsequent input. Creating or updating a level with another level's threshold SHALL return HTTP 400 with code `duplicate_level_xp` and leave the catalog unchanged.

#### Scenario: Operator moves to XP
- **WHEN** the operator opens a new level and immediately moves to XP
- **THEN** the next input goes to XP and the title remains intact

#### Scenario: Threshold already used
- **WHEN** a level draft uses an existing threshold including zero
- **THEN** the admin retains the draft and focuses XP with a localized error
- **AND** the operator can correct the threshold and save
