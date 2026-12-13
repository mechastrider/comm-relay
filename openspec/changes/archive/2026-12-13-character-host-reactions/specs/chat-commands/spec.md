## MODIFIED Requirements

### Requirement: Operator can manage a command catalog
The system SHALL persist chat commands in local SQLite. Each command SHALL have a unique trigger slug, optional unique aliases, enabled flag, per-viewer cooldown seconds, and `action` of `alert`, `show_leaderboard`, `like`, or `buff`. Alert commands SHALL retain the current required splash template, sound, duration, optional media, volume, layout, image-fit, and image-size fields. Show-leaderboard commands SHALL require no splash presentation and SHALL use global leaderboard display duration. Like commands SHALL require `award_id` of an existing award type. Buff commands SHALL require positive integer `points` and MUST NOT require splash presentation. `GET /api/commands` and existing POST-action mutations SHALL expose and accept `action` and `aliases`; omitted action SHALL mean `alert` for backward compatibility; omitted aliases SHALL mean none. Empty media fields SHALL continue to clear alert assets. The operator MUST be able to delete any command.

#### Scenario: Existing alert command
- **WHEN** an existing command row is read after upgrade
- **THEN** its action, aliases, presentation and assets remain available as legacy data

#### Scenario: Create alert command
- **WHEN** the operator creates an alert command with trigger `lurk`
- **THEN** `GET /api/commands` includes its action, empty `aliases`, and current splash, media, sound, layout, image, and duration fields

#### Scenario: Create command
- **WHEN** the operator creates an alert command with trigger `lurk`
- **THEN** `GET /api/commands` includes it and chat never executes the static alert

#### Scenario: Delete seed
- **WHEN** the operator deletes the seeded `gg` command
- **THEN** `!gg` no longer matches and a process restart MUST NOT recreate it

#### Scenario: Save custom image
- **WHEN** the operator updates an alert command with a stored `image_asset` filename
- **THEN** `GET /api/commands` returns that filename for legacy media consumers

#### Scenario: Create leaderboard action
- **WHEN** the operator creates trigger `leaderboard` with action `show_leaderboard`
- **THEN** `GET /api/commands` returns that action and does not require splash presentation fields

#### Scenario: Duplicate trigger rejected
- **WHEN** the operator creates another command using an existing trigger or alias
- **THEN** the request fails with HTTP 400 and a field error on `trigger` or `aliases` as appropriate regardless of action

#### Scenario: Create buff command
- **WHEN** the operator creates trigger `buff` with action `buff` and `points` 5
- **THEN** `GET /api/commands` returns that action and points and `!buff` can match after save

#### Scenario: Create like command
- **WHEN** the operator creates trigger `like` with action `like` and `award_id` `viewer_like`
- **THEN** `GET /api/commands` returns that binding and `!like bob` can match after save

#### Scenario: Invalid like binding
- **WHEN** the operator saves action `like` without an existing `award_id`
- **THEN** the request fails with HTTP 400 and a field error on `award_id`

### Requirement: Server matches a whole bang command line
The matcher SHALL trim whole bang lines and resolve enabled viewer actions by canonical trigger, alias or unique one-edit typo, excluding static alerts. A successful leaderboard action SHALL request display with reason `command`. Unknown, disabled or unmatched lines retain ordinary-chat behavior subject to the fixed host-command rules.

#### Scenario: Viewer requests leaderboard
- **WHEN** enabled `show_leaderboard` trigger `leaderboard` matches `  !LEADERBOARD  ` outside cooldown
- **THEN** visibility is requested once and no alert frame is emitted

#### Scenario: Bang gg
- **WHEN** a viewer sends `  !GG  ` and alert command `gg` is enabled
- **THEN** only an explicitly enabled host GG reaction may voice a response

#### Scenario: Missing bang
- **WHEN** a viewer sends `leaderboard`
- **THEN** the line remains ordinary chat and no command action fires

#### Scenario: Extra words
- **WHEN** the viewer sends `!leaderboard please`
- **THEN** the line remains ordinary chat and no leaderboard request occurs

#### Scenario: Unknown bang
- **WHEN** the viewer sends `!unknown` and no such trigger or unique typo exists
- **THEN** the line remains ordinary chat

#### Scenario: Disabled command
- **WHEN** the viewer sends an exact trigger for a disabled command
- **THEN** the line remains ordinary chat and no action fires

#### Scenario: Request during visibility cooldown
- **WHEN** a valid viewer command fires while automatic triggers are cooling down
- **THEN** the command request bypasses the visibility cooldown but consumes its own per-viewer command cooldown
