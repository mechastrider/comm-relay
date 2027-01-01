## ADDED Requirements

### Requirement: Export selected records with replacement

Settings and the CLI SHALL allow the profile version to replace selected v2 pack records. Replacement SHALL retain validation, dependency and stale preview checks.

#### Scenario: Review profile versions
- **WHEN** an operator enables replacement before previewing an export
- **THEN** Settings offers comparison of both versions for changed records and requires confirmation with the same mode and snapshot
- **AND** opening another export starts with replacement disabled

#### Scenario: Apply a scoped export
- **WHEN** the operator confirms replacement or exports with `--replace-existing`
- **THEN** valid selected profile records overwrite pack edits and restore pack deletions
- **AND** pack-only records, unrelated files and existing implicit dependencies are preserved unless a dependency is explicitly resolved
