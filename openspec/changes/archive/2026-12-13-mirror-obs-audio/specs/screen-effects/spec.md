## MODIFIED Requirements

### Requirement: Transparent composition
The `/overlay/effects/` Browser Source SHALL use the full source rectangle, leave the underlying live scene moving, and become fully transparent by the configured duration (1000–120000 milliseconds). The server SHALL broadcast a live `screen_effect` frame with `effect` (the command action) and `duration_ms`, plus `effect_density_pct` when configured, after accepting the command. The server SHALL include `timing_seed` so clients can reproduce the same firework launch schedule.

#### Scenario: Shared firework timing
- **WHEN** the app and OBS receive the same seeded effect
- **THEN** both compute the same relative whistle and burst times while artwork remains randomized

#### Scenario: Frost finishes
- **WHEN** the duration elapses
- **THEN** the frost has melted and the underlying scene is fully visible
