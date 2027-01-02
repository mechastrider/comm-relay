## ADDED Requirements

### Requirement: Manage natural character addresses
Operators SHALL opt into one-word Unicode names unique across characters including existing speaker names. The editor SHALL suggest a name, recommend natural examples, mark existing bang bindings deprecated and allow disabling them without creating new bindings. The system SHALL count natural and legacy usage locally.

#### Scenario: Shared character identity
- **WHEN** names or legacy bindings address the same character
- **THEN** moderation, memory, cooldowns and message projection use the same character and viewer
- **AND** Live and the OBS messages dock retain review, retry and status feedback

#### Scenario: Named speech
- **WHEN** a viewer uses a configured alias as the speaker token after !say
- **THEN** the eligible speaker voices the remaining phrase without generating a reply

#### Scenario: Upgrade
- **WHEN** a character has only old commands
- **THEN** those commands retain their state and natural chat stays disabled until explicitly enabled
