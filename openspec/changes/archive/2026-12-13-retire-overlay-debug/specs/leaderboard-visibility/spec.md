## MODIFIED Requirements

### Requirement: Leaderboard visibility follows one global policy
The system SHALL support global policies `always`, `automatic`, and `on_request`. `always` SHALL keep production leaderboard surfaces visible unless a runtime manual override is active. `automatic` SHALL begin hidden and allow configured award, meaningful rank-change, dirty-interval, command, and manual triggers. `on_request` SHALL begin hidden and allow only command and manual triggers. Leaderboard preview pages MUST ignore production visibility state.

#### Scenario: Always policy
- **WHEN** the configured policy is `always` and no runtime override exists
- **THEN** every connected production leaderboard surface is visible

#### Scenario: Automatic startup
- **WHEN** the process starts with policy `automatic`
- **THEN** production leaderboard surfaces begin hidden until an eligible trigger occurs
