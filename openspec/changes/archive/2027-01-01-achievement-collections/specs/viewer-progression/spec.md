## ADDED Requirements

### Requirement: All selected achievements
The operator SHALL be able to select and reopen a nonempty distinct set of achievement IDs, including secrets and collections, with metric `achievement_all`, `subject_ids`, target equal to set size (derived if omitted or zero), no single subject or response filter and repeatable false. The active graph including disabled definitions MUST remain acyclic and complete.

#### Scenario: Count historical requirements
- **WHEN** a viewer has earned a requirement multiple times across sessions or revisions and it is now disabled
- **THEN** it counts once toward the displayed received count and total
- **AND** disabled rules cannot earn new unlocks until enabled

#### Scenario: Complete nested collections
- **WHEN** one fact completes multiple levels
- **THEN** each newly satisfied enabled collection unlocks once per revision in the same operation regardless of catalog order
- **AND** eligible unlocks share the existing alert without adding XP

#### Scenario: Reconcile history
- **WHEN** startup, import, editing, merge or reconciliation reveals an already complete set
- **THEN** missing unlocks are backfilled silently and history is retained

#### Scenario: Preserve secrecy
- **WHEN** a public collection depends on hidden achievements
- **THEN** viewer responses and events expose no dependency list or hidden metadata through the collection

#### Scenario: Prevent broken requirements
- **WHEN** a save introduces a missing dependency or cycle or a referenced definition is deleted
- **THEN** the change fails without modifying the graph

## MODIFIED Requirements

### Requirement: Achievement rules use bounded durable metrics
Each achievement SHALL have a stable ID, localized name and description, flags for enabled, secret and announce, and a repeat mode. Its rule SHALL select one metric and a positive target. Metrics cover all-time messages, XP, grants of one award, successful uses of one command, stream participation, contract wins, dispatched replies, filtered AI responses and collections. Unlocks MUST NOT grant XP. Only acyclic collections MAY count other unlocks.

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
