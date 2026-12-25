## ADDED Requirements

### Requirement: AI reaction explanations
The system SHALL keep matched ranges and chosen rule in private history and highlight only chosen matches in operator chat.

#### Scenario: Live stream
- **WHEN** multiple rules match and one is selected
- **THEN** the dock identifies its original words and the private history distinguishes candidates from selection

#### Scenario: Recovery and isolation
- **WHEN** a historical record lacks offsets
- **THEN** the operator sees available attribution without recomputing matches from edited rules
