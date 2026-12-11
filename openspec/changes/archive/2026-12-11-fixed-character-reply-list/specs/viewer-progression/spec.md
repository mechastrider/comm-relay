## ADDED Requirements

### Requirement: Fixed character reply list
A `character_reply_count` revision MAY specify `subject_ids`. The system SHALL reject an empty list, blank or duplicate IDs, a simultaneous `subject_id`, and repeatable mode. Its target SHALL equal the list size. It SHALL count distinct listed responders in dispatched reply facts for the viewer. Order and catalog labels SHALL be irrelevant to revision identity.

#### Scenario: Complete a fixed list
- **WHEN** a viewer receives repeated replies from one of six selected characters
- **THEN** progress is 1/6
- **AND** the last missing responder triggers one ordinary live unlock or a silent historical unlock during reconciliation

#### Scenario: Preserve progress as the character catalog evolves
- **WHEN** a listed character is renamed or another character is added to the catalog
- **THEN** the rule retains its selected IDs, target and progress
- **AND** changing list membership in the editor creates a new revision while reordering IDs preserves the current revision

## MODIFIED Requirements

### Requirement: Achievement rules use bounded durable metrics
Each achievement SHALL have a stable ID, localized name and description, flags for enabled, secret and announce, and a repeat mode. Its rule SHALL select one metric and a positive target. Metrics are all-time messages, XP, grants of one award, successful uses of one command, stream participation, contract wins, or dispatched replies counted across any character, for one selected ID, or once per member of a fixed list. Unlocks MUST NOT grant XP or recursively contribute to a metric.

#### Scenario: Save an award or command rule
- **WHEN** a new condition refers to an award or command
- **THEN** its subject must exist in the current catalog

#### Scenario: Social command accounting
- **WHEN** a like or buff command succeeds
- **THEN** it counts toward its command metric, and a received viewer_like grant counts toward its award metric
- **AND** rejected or cooldown matches do not count

#### Scenario: Award-specific progress
- **WHEN** an enabled achievement targets 10 grants of award `spotter` and a viewer receives the tenth successful grant
- **THEN** the achievement unlocks once from the committed award history
- **AND** the unlock does not change XP

#### Scenario: Failed command does not count
- **WHEN** a recognized command is rejected by its cooldown or does not complete successfully
- **THEN** its successful-command achievement metric does not increase

#### Scenario: Command rename preserves progress identity
- **WHEN** a successful command event is recorded and the operator later changes that command's trigger
- **THEN** the event retains the stable command id selected at execution time
- **AND** an achievement targeting that command id continues to count it

#### Scenario: Unresolvable legacy command remains non-qualifying
- **WHEN** an upgraded historical command event has no stored command id and its saved trigger no longer resolves to a current command
- **THEN** the event remains in durable history
- **AND** it does not increase any id-based command achievement metric

#### Scenario: Deleted subject remains understandable
- **WHEN** an award referenced by an existing achievement is later deleted
- **THEN** the achievement retains its snapshotted subject label, stops gaining progress, and remains editable

#### Scenario: Buff does not inflate Spotter
- **WHEN** an achievement targets 10 grants of award `spotter` and Alice's Spotter is buffed five times
- **THEN** the spotter grant count remains 1

#### Scenario: Count a dispatched reply
- **WHEN** a production addressed reply is dispatched to an identified viewer
- **THEN** the viewer earns one count for its character and one towards any-character conditions
- **AND** replay, audit cleanup, rejected requests, previews and unsolicited keyword reactions produce no extra count
