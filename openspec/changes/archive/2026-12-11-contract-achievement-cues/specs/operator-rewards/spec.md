## MODIFIED Requirements

### Requirement: Contract settlement grants a catalog reward snapshot
Catalog-backed settlement SHALL grant the captured points once and use the stored reward id, name and media even after catalog deletion. Direct XP settlement SHALL grant points and one contract win without incrementing named award counts. Both modes SHALL use existing XP, event and leaderboard accounting.

#### Scenario: Deleted catalog item is awarded
- **WHEN** an active contract's source reward was deleted after announcement and the operator selects a winner
- **THEN** settlement grants the snapshotted points once and emits a normal award alert using the captured presentation

#### Scenario: Contract award reaches existing consumers
- **WHEN** winner settlement commits
- **THEN** XP, leaderboard publication, interaction events, and alert behavior match a manual grant of the promised reward
