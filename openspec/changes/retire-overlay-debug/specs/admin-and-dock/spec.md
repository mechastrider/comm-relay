## MODIFIED Requirements

### Requirement: Unsaved admin drafts use an application confirmation dialog
The admin SHALL use its shared, styled `<dialog>` confirmation rather than a native browser confirmation for every action that discards unsaved changes. The progression catalog and editable Settings sections MUST use this dialog. It SHALL explain that the current draft will be lost, offer a safe cancel action and an explicit discard action, restore focus to the initiating control after cancel, and prevent the discarded navigation or reset when canceled.

#### Scenario: Keep progression draft
- **WHEN** the operator edits a level and selects another level, then chooses to keep editing
- **THEN** the application dialog closes, focus returns to the selected catalog row, and the current level draft remains unchanged

#### Scenario: Discard Settings section draft
- **WHEN** the operator edits a Settings section and changes section or chooses Reset, then confirms discard
- **THEN** the application dialog closes and the selected section or baseline reset proceeds without a native browser dialog

### Requirement: Achievement administration uses the catalog editor pattern
The Achievements section SHALL provide a searchable and filterable catalog list beside a detail editor. Rows SHALL summarize the condition and expose enabled, secret, and repeatable states. The editor SHALL group identity, condition, and behavior fields, show a readable condition preview, validate inline, and provide Save, Delete, and Test unlock actions. Changing a rule field MUST require confirmation that a new revision and silent reconciliation will be created. Test unlock MUST show the current draft locally without saving it.

#### Scenario: Test a dirty achievement draft
- **WHEN** the operator edits an achievement presentation and chooses Test unlock
- **THEN** the dialog renders its current name and icon via the isolated alert renderer without persistence or production broadcast

#### Scenario: Save a condition change
- **WHEN** the operator confirms changing the metric or target
- **THEN** the new revision is saved, reconciliation progress is reported, and the selected row remains active

### Requirement: Unlock alert settings are shared and testable
The Unlock alerts section SHALL configure global achievement and level notification toggles plus shared layout, built-in sound or silence, volume, and duration. The level and achievement editors SHALL offer local draft checks with replay and close controls.

#### Scenario: Preview level alert settings
- **WHEN** the operator changes sound and duration without saving and chooses Test level-up
- **THEN** the local preview renders the draft title and rank emblem with the current presentation settings without opening a WebSocket
- **AND** closing the dialog returns focus to Test and retains the draft

### Requirement: Production OBS URL copy remains unchanged

Existing Studio and setup copy actions for production `/overlay`, `/overlay/leaderboard`, `/overlay/alert`, `/overlay/recap`, and `/dock/messages` MUST remain available in both ordinary and simulated sessions.

#### Scenario: Production chat URL copy
- **WHEN** the operator copies the primary chat Browser Source URL from Studio setup
- **THEN** the URL uses `/overlay` or pinned `?preset=` forms
- **AND** the same source works with the isolated simulator after restarting with `-simulate`

## REMOVED Requirements

### Requirement: Dedicated overlay test surfaces work without Studio test panel
**Reason**: Dedicated debug delivery has been retired.
**Migration**: Use ordinary OBS URLs with `-simulate` or the local draft preview.
