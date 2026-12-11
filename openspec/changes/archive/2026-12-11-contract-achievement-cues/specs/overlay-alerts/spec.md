## ADDED Requirements

### Requirement: Contract completion identifies the objective
The protected award card SHALL show the contract title, winner, original objective and XP once for either payout mode.

#### Scenario: Publish after settlement
- **WHEN** the operator confirms the winner for a contract
- **THEN** the award frame carries the contract id, title and objective alongside the captured media and points

### Requirement: Studio rehearses a catalog achievement
Studio SHALL present the selected achievement with its real name, icon and progression sound in the isolated alert preview.

#### Scenario: Replay a catalog entry
- **WHEN** the operator selects an achievement and replays the sample
- **THEN** the preview renders the selected entry without publishing a live alert or recording an unlock
