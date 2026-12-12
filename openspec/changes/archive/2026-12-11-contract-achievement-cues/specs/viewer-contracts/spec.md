## MODIFIED Requirements

### Requirement: The operator can open one viewer contract
`POST /api/viewer-contracts/open` SHALL trim and validate title (1–80 code points) and objective (1–280). The caller SHALL select an existing `reward_id` or integer `points` (1–2147483647). The server SHALL reject a second active contract with HTTP 409. Success SHALL persist and return the active contract and enqueue its announcement.

#### Scenario: Open a contract
- **WHEN** the operator opens `Find Loot` with a valid objective and existing `spotter` reward while no contract is active
- **THEN** the API returns the new active contract and one announcement is broadcast

#### Scenario: Another contract is active
- **WHEN** the operator tries to open a second contract
- **THEN** the API returns HTTP 409 and neither contract is changed or announced

#### Scenario: Invalid input
- **WHEN** the title or objective is empty or too long, or `reward_id` is unknown
- **THEN** the API returns HTTP 400 with a UI-safe error and no contract is created
