## MODIFIED Requirements

### Requirement: Optional host voice for live level promotions
The operator SHALL be able to enable a moderated host congratulation for an eligible live upward level change. The progression banner SHALL be published independently of voice generation. A voice clip SHALL play only alongside the matching promotion and only if ready before its deadline.

#### Scenario: Live promotion with a host
- **WHEN** an eligible promotion occurs with level alerts and host voice enabled
- **THEN** the progression banner appears immediately and the host may congratulate the viewer by the new level title using the configured review policy
- **AND** the OBS messages dock supports reviewing the candidate, identifying its viewer and performer, and approving or rejecting it

#### Scenario: Promotion queued behind a reward
- **WHEN** an award, contract payout or social award immediately precedes its promotion
- **THEN** the host preparation deadline SHALL include both banner durations, capped by the AI job lifetime
- **AND** a promotion without a preceding reward retains its own banner window

#### Scenario: Late or ineligible congratulations
- **WHEN** the clip misses its deadline, the banner is excluded, or the progression change is historical
- **THEN** no congratulation is played
