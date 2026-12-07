## ADDED Requirements

### Requirement: Review and resolve import conflicts

Settings SHALL compare changed fields of divergent records and allow operators to skip, accept the profile version, or take the pack version for each whole record. Long text SHALL offer highlighted comparison and full source JSON SHALL remain available.

#### Scenario: Review and revise a decision
- **WHEN** an operator selects a side during preview
- **THEN** the plan and totals reflect the selection, which remains reversible until apply
- **AND** changed input requires a new review before writing

#### Scenario: Keep a reviewed pair
- **WHEN** an operator applies the profile choice
- **THEN** import remembers the pair in the profile, preserving the profile record, repository and export baseline
- **AND** subsequent imports skip review for the identical pair and evaluate changed records again

#### Scenario: Skip or restore
- **WHEN** a record was deleted locally
- **THEN** the operator can keep its absence or explicitly restore it from the pack
- **AND** skipping an unresolved conflict leaves it available for later review
