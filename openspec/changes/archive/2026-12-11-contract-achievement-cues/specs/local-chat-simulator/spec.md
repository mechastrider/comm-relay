## ADDED Requirements

### Requirement: The simulator can unlock a selected achievement
The simulator SHALL allow an operator to select an actor and catalog achievement and invoke an explicit unlock independently of its condition. The simulator-only action SHALL persist unlock history in its isolated profile and play the recognition banner.

#### Scenario: Rehearse a one-time achievement twice
- **WHEN** the operator unlocks the same one-time revision twice for one actor
- **THEN** both rehearsals show the banner and the actor retains one occurrence in history
