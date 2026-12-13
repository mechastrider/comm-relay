## MODIFIED Requirements

### Requirement: Command audio monitoring in the application
The admin SHALL mirror all live OBS sounds by default across navigation without requiring OBS. One accessible switch (`admin.command_sound_enabled`) controls monitoring independently of message notifications. The app SHALL respect event volume, silence, safe custom file priority, scheduling and cancellation. Isolated rehearsals MUST NOT trigger a second copy.

#### Scenario: Live alert coverage
- **WHEN** a command, greeting, award, contract, achievement, promotion or character alert has audio
- **THEN** the app plays it in the same alert slot as the overlay
- **AND** matching level speech follows the overlay rules for queued, visible, cancelled and expired events

#### Scenario: Screen effect monitoring
- **WHEN** an audible screen effect starts during an alert
- **THEN** the app plays it independently at the local Studio level, default 70 percent
- **AND** zero volume and snow stay silent

#### Scenario: Command voice clip
- **WHEN** a live command alert with a stored sound file arrives while app monitoring is enabled
- **THEN** the app plays that clip at its configured volume
- **AND** the same command remains independently audible in the alert overlay

#### Scenario: Greeting voice clip
- **WHEN** a live automatic-greeting alert with a stored sound file arrives while the same setting is enabled
- **THEN** the app plays that greeting clip at its configured volume

#### Scenario: Disable monitoring
- **WHEN** the operator saves the setting as disabled
- **THEN** active sounds and pending playback stop
- **AND** overlay audio and message notification settings are unaffected

#### Scenario: Playback recovery
- **WHEN** autoplay is blocked or an audio asset cannot play
- **THEN** admin navigation and live event processing remain usable
- **AND** blocked autoplay has a visible, keyboard-accessible recovery action
- **AND** recovery does not replay stale commands

#### Scenario: Burst and lifecycle
- **WHEN** multiple alerts arrive, the connection reconnects, or the app closes
- **THEN** playback uses a bounded queue with the existing alert scheduling policy, avoids overlapping command clips, never restores historical sounds, and releases timers and audio resources on shutdown
