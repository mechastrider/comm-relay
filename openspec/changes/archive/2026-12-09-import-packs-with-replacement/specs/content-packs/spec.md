## ADDED Requirements

### Requirement: Import selected records with replacement

Settings and the CLI SHALL allow the operator to take the pack version of selected records as a single import decision. Imports with replacement SHALL retain normal validation and dependency checks.

#### Scenario: Preview before replacing local definitions
- **WHEN** an operator enables replacement in the Settings import dialog and previews the selected records
- **THEN** the plan identifies replacements and offers comparison of the existing and incoming versions
- **AND** applying the plan requires confirmation with the same mode and snapshot
- **AND** opening a new import starts with replacement disabled

#### Scenario: Restore a selected pack over local edits
- **WHEN** an operator applies an import with replacement and the pack contains a changed or locally deleted record in the selected scope
- **THEN** the pack version is applied for that record when it passes validation
- **AND** profile-only records and dependencies outside the selection are preserved

### Requirement: Explain standalone pack validation failures

The CLI SHALL report validation fields and reasons for rejected v2 records when validating a pack without a destination profile.

#### Scenario: Check an invalid keyword group before import
- **WHEN** an operator validates a pack with too many alternatives in a keyword rule group
- **THEN** the CLI identifies the invalid record and the affected group
- **AND** the command reports a failed validation without applying the pack to a user profile
