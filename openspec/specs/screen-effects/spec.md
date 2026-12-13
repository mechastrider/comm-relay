## Purpose

Let viewers trigger temporary vector artwork above a live OBS scene.

## Requirements

### Requirement: Viewer-triggered screen effects
Any viewer SHALL be able to invoke an enabled snow, frost or fireworks command subject to its per-viewer cooldown. Different effects SHALL overlap. A repeated request for an active effect SHALL be suppressed without extending, restarting or queuing it.

#### Scenario: Two viewers request snow
- **WHEN** a second viewer requests snow while snow is visible
- **THEN** the original end time is preserved and the dock receives the suppressed outcome

### Requirement: Transparent composition
The `/overlay/effects/` Browser Source SHALL use the full source rectangle, leave the underlying live scene moving, and become fully transparent by the configured duration (1000–120000 milliseconds). The server SHALL broadcast a live `screen_effect` frame with `effect` (the command action) and `duration_ms`, plus `effect_density_pct` when configured, after accepting the command. The server SHALL include `timing_seed` so clients can reproduce the same firework launch schedule.

#### Scenario: Shared firework timing
- **WHEN** the app and OBS receive the same seeded effect
- **THEN** both compute the same relative whistle and burst times while artwork remains randomized

#### Scenario: Frost finishes
- **WHEN** the duration elapses
- **THEN** the frost has melted and the underlying scene is fully visible

### Requirement: Local previews and portable commands
Studio and the command editor SHALL preview the same animation in isolation. Command exports SHALL preserve effect and duration in the commands section.

#### Scenario: Studio rehearsal
- **WHEN** the operator previews fireworks in Studio
- **THEN** the Effects source shows the animation in the shared Studio preview stage. Switching sources preserves the toolbar and column layout. The preview toolbar provides the production Browser Source URL, and the inspector offers effect selection, rehearsal duration and playback. Rehearsal settings do not modify saved commands

#### Scenario: Step a fractional duration in the editor or Studio
- **WHEN** the operator steps an effect duration of 7.5 seconds up or down once within its supported range
- **THEN** the control SHALL show 8.5 or 6.5 seconds respectively and still accept manually entered millisecond precision

### Requirement: Variation and density
Each accepted start and rehearsal SHALL generate fresh motion and composition for the chosen effect. Command density and local rehearsal density SHALL be adjustable from 10 to 300 percent, defaulting to 100 percent when omitted. Changing rehearsal density SHALL leave the saved command unchanged.

#### Scenario: Compare firework displays
- **WHEN** an operator rehearses fireworks at the same duration with increased density
- **THEN** the effect schedules more bursts and sparks with independently varied launch positions, timing, colors and spread

#### Scenario: Replay frost or snow
- **WHEN** frost or snow is played again
- **THEN** frost corners grow independently or snow follows newly sampled wind and flake trajectories

### Requirement: Optional phrase-triggered screen effects
An enabled effect action SHALL optionally listen to ordinary viewer messages using the local character keyword group and typo semantics. Hidden, service, bot, AI and bang messages SHALL be ineligible. A shared per-effect automatic pause (default 30 seconds) and active animation suppression SHALL skip repeats without queueing. Matching SHALL preserve ordinary chat classification.

#### Scenario: Celebrate in chat
- **WHEN** a viewer writes a matching greeting, including a permitted typo
- **THEN** the configured effect plays and the messages dock identifies it on the source message

#### Scenario: Check an unsaved rule
- **WHEN** the operator checks a sample in Interactive → Reactions → Viewer actions
- **THEN** the editor shows the matched words and exact or approximate status and offers an isolated animation preview

#### Scenario: Several actions match
- **WHEN** several enabled actions match a single ordinary message
- **THEN** the first available action in trigger order starts, skipping active or cooling effects

### Requirement: Fireworks and frost have independent audio levels
The effects source SHALL play a launch whistle and one pop per visible firework burst and a short crackle for frost. Studio SHALL preview levels from 0 to 100 and include the selected levels in the OBS source URL.

#### Scenario: Mute frost
- **WHEN** frost volume is zero and fireworks volume is positive
- **THEN** both animations remain visible and only fireworks plays audio

#### Scenario: Rehearse successive bursts
- **WHEN** the operator plays fireworks in Studio
- **THEN** each pop begins on the first frame showing that burst's sparks, using the same timing as the OBS source
- **AND** Studio indicates playback, mute or unavailable audio based on the preview audio context
