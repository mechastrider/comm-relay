## ADDED Requirements

### Requirement: Restrained snow and banner entry
Polar Night chat SHALL vary the position, drift and duration of a brief snow effect per new message. Banner layouts across themes SHALL open once from a centered horizontal strip without flashing or changing playback timing. Both effects SHALL be static under reduced motion.

#### Scenario: New seasonal chat row
- **WHEN** a message arrives in Polar Night with motion enabled
- **THEN** snow drifts briefly near the frosted edge and fades away without looping

#### Scenario: Banner appears
- **WHEN** a banner enters with motion enabled
- **THEN** the strip widens and opens vertically to show the full banner without stretching its contents

#### Scenario: Reduced motion
- **WHEN** reduced motion is requested
- **THEN** the frost remains static and the complete banner appears immediately
