## ADDED Requirements

### Requirement: AI speech stress marks
The system SHALL use ё and contextual U+0301 in synthesized Russian segments only. Compare stop words without stress marks.

#### Scenario: Live stream
- **WHEN** a spoken homograph needs disambiguation
- **THEN** the model receives pronunciation guidance without changing display text or recorded cues

#### Scenario: Recovery and isolation
- **WHEN** a stop word contains an added acute accent
- **THEN** the same denylist entry still matches and the word is never synthesized
