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
