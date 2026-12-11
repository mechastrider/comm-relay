## Purpose

Let viewers trigger temporary vector artwork above a live OBS scene.

## Requirements

### Requirement: Viewer-triggered screen effects
Any viewer SHALL be able to invoke an enabled snow, frost or fireworks command subject to its per-viewer cooldown. Different effects SHALL overlap. A repeated request for an active effect SHALL be suppressed without extending, restarting or queuing it.

#### Scenario: Two viewers request snow
- **WHEN** a second viewer requests snow while snow is visible
- **THEN** the original end time is preserved and the dock receives the suppressed outcome

### Requirement: Transparent composition
The `/overlay/effects/` Browser Source SHALL use the full source rectangle, leave the underlying live scene moving, and become fully transparent by the configured duration (1000–120000 milliseconds). The server SHALL broadcast a live `screen_effect` frame with `effect` (the command action) and `duration_ms` after accepting the command.

#### Scenario: Frost finishes
- **WHEN** the duration elapses
- **THEN** the frost has melted and the underlying scene is fully visible

### Requirement: Local previews and portable commands
Studio and the command editor SHALL preview the same animation in isolation. Command exports SHALL preserve effect and duration in the commands section.

#### Scenario: Studio rehearsal
- **WHEN** the operator previews fireworks in Studio
- **THEN** the Effects source shows the animation in the shared Studio preview stage. Switching sources preserves the toolbar and column layout. The preview toolbar provides the production Browser Source URL, and the inspector offers effect selection, rehearsal duration and playback. Rehearsal settings do not modify saved commands
