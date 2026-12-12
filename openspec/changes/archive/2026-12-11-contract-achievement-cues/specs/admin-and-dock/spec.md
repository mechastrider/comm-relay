## MODIFIED Requirements

### Requirement: Live provides a viewer contracts workspace
Live SHALL offer a localized contract workspace with labeled title, objective, direct XP and optional catalog reward fields. An active contract SHALL show its frozen terms and announcement time with repeat, award and close actions. The form SHALL explain loading, validation and request failures, preserve failed drafts and permit retry.

#### Scenario: Draft and announce
- **WHEN** the operator enters valid contract text, selects an award, and activates Announce
- **THEN** the active contract replaces the draft only after the server confirms it was persisted

#### Scenario: Reward catalog is empty
- **WHEN** no award types exist
- **THEN** the operator can still announce a direct XP contract

#### Scenario: Another client opened a contract
- **WHEN** opening the draft returns HTTP 409
- **THEN** the view reloads current state, preserves the draft locally, and explains the conflict

#### Scenario: Confirm a winner inside the OBS messages dock
- **WHEN** the operator opens Contracts from the messages dock and selects a viewer
- **THEN** the embedded workspace shows the viewer, contract title, objective and payout before confirmation and reports success or a recoverable failure
