## MODIFIED Requirements

### Requirement: Achievement rules use bounded durable metrics
Each achievement SHALL have a stable ID, localized name and description, flags for enabled, secret and announce, and a repeat mode. Its rule SHALL select one metric and a positive target. Metrics are all-time messages, XP, grants of one award, successful uses of one command, stream participation, contract wins, or dispatched replies from any character or a selected character ID. Unlocks MUST NOT grant XP or recursively contribute to a metric.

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

## ADDED Requirements

### Requirement: Achievement artwork and catalog copies
The operator SHALL be able to create an unsaved copy with its own identity, change its threshold, upload or remove a static SVG, JPEG or PNG icon up to 512 KiB, and preview the icon against light and dark backgrounds. Icons SHALL be presentation metadata. A locked secret achievement MUST conceal its icon in viewer detail.

#### Scenario: Customize an existing achievement
- **WHEN** the operator changes only its icon
- **THEN** its revision and previously earned occurrences remain intact
- **AND** clearing the icon restores the standard emblem

#### Scenario: Copy a condition
- **WHEN** the operator saves a copy with a different target
- **THEN** both independent definitions retain their respective targets
