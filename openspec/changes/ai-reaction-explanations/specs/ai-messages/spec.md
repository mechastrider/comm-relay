## ADDED Requirements

### Requirement: AI reaction explanations
The system SHALL keep matched ranges and chosen rule in private history and highlight only chosen matches in operator chat.

#### Scenario: Live stream
- **WHEN** multiple rules match and one is selected
- **THEN** the dock identifies its original words and the private history distinguishes candidates from selection

#### Scenario: Recovery and isolation
- **WHEN** a historical record lacks offsets
- **THEN** show saved attribution without recomputing matches

#### Scenario: History navigation
- **WHEN** an operator follows a rule or source link
- **THEN** the top-level admin responds to query changes and explains missing rules or messages outside the chat buffer
