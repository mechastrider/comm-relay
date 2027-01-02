# content-packs Specification

## Purpose

Transfer operator-authored stream content between a CommRelay profile and a Git checkout, preserving independent edits on both sides.

## Requirements

### Requirement: Bidirectional content transfer

The desktop and headless executables SHALL run pack commands before starting the application. Settings SHALL offer the same preview and transfer for commands, greetings, characters and bindings, host reactions and context, awards, levels and achievements. V2 exports SHALL include referenced media and omit credentials, provider configuration, overlay presets, history and viewer data.

#### Scenario: Return to content pack settings
- **WHEN** an operator returns to Settings or reloads the same admin client
- **THEN** Settings shows the last directory and separate import and export buttons, emphasizing the last operation
- **AND** import and export share the directory and remember their category selections independently

#### Scenario: Review a transfer in the dialog
- **WHEN** an operator opens either transfer action
- **THEN** the dialog restores its selections and previews changes and skipped records before applying
- **AND** unchanged records are collapsed, conflicts can be compared in place, and the footer stays reachable while scrolling

#### Scenario: Restore a repository checkout
- **WHEN** an operator imports a v2 export into a new profile with the host selected
- **THEN** saved definitions retain their IDs and referenced media are installed
- **AND** an unchanged subsequent export produces no repository diff

#### Scenario: Transfer an achievement
- **WHEN** exporting one achievement with an award or command subject
- **THEN** the export includes that subject by default
- **AND** an existing dependency selected only through a reference keeps its local definition until the operator explicitly selects its replacement
- **AND** import skips an unresolved dependency and reports the affected record

### Requirement: Preserve independent edits

The transfer SHALL compare each selected record to its last successful synchronization on both sides. A mismatch on first contact, divergent edits or a destination deletion SHALL skip the record unless the operator explicitly resolves it. An absent source SHALL never delete a destination record. Independent records SHALL continue.

#### Scenario: Edit from Git and Settings
- **WHEN** an award has diverged and another award changed only on the source
- **THEN** the conflict report includes both versions and the independent change is applied
- **AND** the skipped award retains its previous common version

#### Scenario: Preview before writing
- **WHEN** an operator previews import or export in Settings and then changes a selected record outside the application
- **THEN** applying the stale preview is rejected before transfer
- **AND** CLI dry-run and UI preview preserve both destinations

#### Scenario: Read a v1 pack
- **WHEN** an operator selects a schema-v1 pack of characters, commands or greetings
- **THEN** CommRelay can inspect, validate and import it
- **AND** writing a new v2 export requires another directory

### Requirement: Review and resolve import conflicts

Settings SHALL compare changed fields of divergent records and allow operators to skip, accept the profile version, or take the pack version for each whole record. Long text SHALL offer highlighted comparison and full source JSON SHALL remain available.

#### Scenario: Review and revise a decision
- **WHEN** an operator selects a side during preview
- **THEN** the plan and totals reflect the selection, which remains reversible until apply
- **AND** changed input requires a new review before writing

#### Scenario: Keep a reviewed pair
- **WHEN** an operator applies the profile choice
- **THEN** import remembers the pair in the profile, preserving the profile record, repository and export baseline
- **AND** subsequent imports skip review for the identical pair and evaluate changed records again

#### Scenario: Skip or restore
- **WHEN** a record was deleted locally
- **THEN** the operator can keep its absence or explicitly restore it from the pack
- **AND** skipping an unresolved conflict leaves it available for later review

### Requirement: Portable keyword reaction rules
Host content SHALL carry ordered keyword rule definitions, phrase groups, operator instructions, typo settings and character or emotion references. The pack SHALL include dependent characters and their media under normal dependency selection. Exports and imports SHALL preserve the enabled state of each rule.

#### Scenario: Restore keyword reactions on another profile
- **WHEN** an operator exports host content and imports it on a fresh profile
- **THEN** rule order, enabled states, phrases, performer and permitted emotions survive a subsequent export

#### Scenario: Apply older host content
- **WHEN** the incoming host record omits the keyword rule field
- **THEN** importing the record preserves existing local keyword rules

### Requirement: Explain import validation failures

Settings and the CLI SHALL report validation fields and reasons when a candidate record cannot be applied to the destination profile. Settings SHALL identify a validation failure separately from the result of comparing two record versions. Reports SHALL retain the versions available for comparison and allow revision of any existing conflict choice.

#### Scenario: An incoming keyword rule has too many alternatives
- **WHEN** an import preview or apply rejects a host record because a keyword rule group exceeds the allowed number of alternatives
- **THEN** the report identifies the rule and group and states the supported range
- **AND** the destination host record is preserved
- **AND** independent applicable records can still be imported

### Requirement: Import selected records with replacement

Settings and the CLI SHALL allow the operator to take the pack version of selected records as a single import decision. Imports with replacement SHALL retain normal validation and dependency checks.

#### Scenario: Preview before replacing local definitions
- **WHEN** an operator enables replacement in the Settings import dialog and previews the selected records
- **THEN** the plan identifies replacements and offers comparison of the existing and incoming versions
- **AND** applying the plan requires confirmation with the same mode and snapshot
- **AND** opening a new import starts with replacement disabled

#### Scenario: Restore a selected pack over local edits
- **WHEN** an operator applies an import with replacement and the pack contains a changed or locally deleted record in the selected scope
- **THEN** the pack version is applied for that record when it passes validation
- **AND** profile-only records and dependencies outside the selection are preserved

### Requirement: Export selected records with replacement

Settings and the CLI SHALL allow the profile version to replace selected v2 pack records. Replacement SHALL retain validation, dependency and stale preview checks.

#### Scenario: Review profile versions
- **WHEN** an operator enables replacement before previewing an export
- **THEN** Settings offers comparison of both versions for changed records and requires confirmation with the same mode and snapshot
- **AND** opening another export starts with replacement disabled

#### Scenario: Apply a scoped export
- **WHEN** the operator confirms replacement or exports with `--replace-existing`
- **THEN** valid selected profile records overwrite pack edits and restore pack deletions
- **AND** pack-only records, unrelated files and existing implicit dependencies are preserved unless a dependency is explicitly resolved

### Requirement: Explain standalone pack validation failures

The CLI SHALL report validation fields and reasons for rejected v2 records when validating a pack without a destination profile.

#### Scenario: Check an invalid keyword group before import
- **WHEN** an operator validates a pack with too many alternatives in a keyword rule group
- **THEN** the CLI identifies the invalid record and the affected group
- **AND** the command reports a failed validation without applying the pack to a user profile

### Requirement: Portable dictionary records

V2 packs SHALL transfer shared dictionary definitions, switches and independently synchronized articles with stable IDs through Settings and CLI. Selecting a dictionary SHALL include its articles.

#### Scenario: Portable dictionary records
- **WHEN** importing a dictionary-only pack and exporting it from a fresh profile
- **THEN** enabled states, article IDs, parent references, aliases and text survive the round trip
- **AND** absent source records preserve local definitions

### Requirement: Portable character achievements and icons
Achievements SHALL carry optional icon media, rule subjects and stable IDs through both Settings and CLI transfer. An absent icon field in an incoming record MUST preserve existing local artwork when that record is applied.

#### Scenario: Restore character achievement artwork
- **WHEN** a streamer exports a rule specific to a character and imports it into a fresh profile
- **THEN** the character dependency and both records' media travel with the rule by default
- **AND** a subsequent export preserves the same IDs and artwork without exporting viewer activity

#### Scenario: Transfer an any-character rule
- **WHEN** the reply-count rule omits both subject_id and subject_ids
- **THEN** no character definition is required

### Requirement: Screen effect commands travel with the commands section
The commands section SHALL retain the built-in effect action, duration and optional density along with the command identity, trigger, aliases and cooldown.

#### Scenario: Restore seasonal commands
- **WHEN** a pack containing a frost command is imported into a fresh profile and exported again
- **THEN** the command keeps its ID, effect and duration without requiring media assets. Older packs with omitted density preserve an existing density on import

### Requirement: Portable fixed character reply list
A `character_reply_count` achievement record with `subject_ids` SHALL preserve the fixed set and resolve each ID using character dependency selection and import validation.

#### Scenario: Restore a selected cast
- **WHEN** an operator exports and imports a fixed-list achievement into a fresh profile
- **THEN** the restored rule references the same character IDs and exports with the same dependencies

For example, `achievements/all_frequencies.json` in the MW5 pack can contain:

```json
{
  "id": "all_frequencies",
  "name": "На всех частотах",
  "enabled": true,
  "announce": true,
  "metric": "character_reply_count",
  "subject_ids": ["jake", "ryana", "fahad", "malthus", "bounty_hunter", "rom"],
  "target": 6,
  "repeatable": false
}
```

The same fields are accepted by the achievement create/update actions. Omit
`subject_id` for a fixed list. The target defaults to the size of the list and
must match it when supplied with a positive value. Exports use sorted IDs.
Omitting `subject_ids` retains ordinary reply counting for one or all characters.

### Requirement: Portable AI response conditions
Achievement packs SHALL preserve dispatch filters, threshold and secrecy and resolve references against the effective character and host catalogs.

#### Scenario: Portable AI response conditions
- **WHEN** an image belongs to a different character
- **THEN** import identifies the image field and skips the invalid achievement

#### Scenario: Select a rule with external references
- **WHEN** an achievement references a character image or a host keyword rule
- **THEN** normal export includes the appropriate character or host dependencies unless external references are requested
- **AND** import uses the effective destination definitions and honors the host import selection
- **AND** personal response facts remain local to the profile

### Requirement: Portable effect phrase rules
The commands section SHALL transfer authored phrase groups, enabled state, typo allowance and automatic pause. Runtime deadlines SHALL stay local.

#### Scenario: Import an older effect record
- **WHEN** an existing effect is updated from a pack omitting its phrase rule
- **THEN** its local phrase configuration is preserved

### Requirement: Portable episodes
Shared v2 transfer SHALL support episodes with ordered scenes, optional script_only cast ID lists, stable cue IDs, character dependencies and referenced audio from Settings and CLI.
#### Scenario: Restore a briefing
- **WHEN** a prepared episode travels through Git to a fresh profile
- **THEN** export preserves IDs, references and audio without runtime history or credentials
- **AND** older packs without episodes leave existing episodes intact and divergent edits use conflict review

### Requirement: Portable take inputs
Episode transfer SHALL retain optional take_inputs with the recording and its signature.
#### Scenario: Transfer prepared audio
- **WHEN** an episode is exported, imported into a fresh profile and exported again
- **THEN** voice, delivery, character, text, portrait reference and recording survive
- **AND** importing a cue without metadata does not synthesize or rewrite signatures

### Requirement: Portable achievement collections
V2 transfers SHALL resolve `achievement_all` subject_ids as achievement dependencies recursively and validate the resulting profile graph.

#### Scenario: Forward references
- **WHEN** a selected collection precedes its requirements
- **THEN** validation, preview and transfer resolve them independently of file order and preserve IDs on export

#### Scenario: External requirement
- **WHEN** a requirement is absent from the pack
- **THEN** validation lists it as external and import requires a matching destination or reports a conflict

#### Scenario: Invalid chain
- **WHEN** importing a chain would create a cycle including an existing profile record or leave an unresolved dependency
- **THEN** preview and apply report the problem without committing a partial achievement chain

### Requirement: Portable chat addresses
Character records SHALL carry ordered chat names and their enabled state alongside legacy bindings. Missing address settings SHALL preserve existing settings on update.

#### Scenario: Character transfer
- **WHEN** a character is exported, imported into an empty profile and exported again
- **THEN** the names, enabled state, ID, bindings and media survive while usage counters remain local

### Requirement: Portable exact keyword settings
Host transfers SHALL preserve exact_match and priority_over_names with the existing ordered rules and references.

#### Scenario: Mixed generations
- **WHEN** a pack contains priority exact rules and legacy rules without either field
- **THEN** the former retain both flags and the latter retain ordinary matching through import and re-export
