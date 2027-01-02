## ADDED Requirements

### Requirement: Individual Polar Night frost
Polar Night chat SHALL vary the static snowflake and ice positions independently across messages and keep each row's decoration stable, including under reduced motion.

#### Scenario: Neighboring messages after entry
- **WHEN** messages with different identities are visible after entry
- **THEN** their frost patterns vary and remain stationary while the rows are displayed
- **AND** restoring the same platform and message ID restores the same frost placement
