## MODIFIED Requirements

### Requirement: Portable AI character packs

The content-pack CLI SHALL export a saved character catalog, its visual assets and presentation, command bindings, and optional host reactions and context without provider settings, credentials or runtime history in v2. The CLI SHALL continue to accept existing packs that contain commands and greetings.

#### Scenario: Restore a character catalog on another PC
- **WHEN** an operator applies a pack with portable characters to a new profile
- **THEN** the CLI restores the character catalog, referenced portraits, command bindings, and explicitly selected host content
- **AND** applying the pack again updates matching IDs without duplicates

#### Scenario: Preview an import into an existing profile
- **WHEN** an operator dry-runs a pack import into an existing profile
- **THEN** the CLI reports the character decisions and detects missing assets and character command conflicts without modifying that profile
- **AND** an actual import preserves shared AI settings and imports v1 shared settings only when explicitly requested
