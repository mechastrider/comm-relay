## ADDED Requirements
### Requirement: Portable episodes
Shared v2 transfer SHALL support episodes with ordered scenes, optional script_only cast ID lists, stable cue IDs, character dependencies and referenced audio from Settings and CLI.
#### Scenario: Restore a briefing
- **WHEN** a prepared episode travels through Git to a fresh profile
- **THEN** export preserves IDs, references and audio without runtime history or credentials
- **AND** older packs without episodes leave existing episodes intact and divergent edits use conflict review
