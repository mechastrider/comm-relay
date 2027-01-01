## ADDED Requirements

### Requirement: Portable take inputs
Episode transfer SHALL retain optional take_inputs with the recording and its signature.
#### Scenario: Transfer prepared audio
- **WHEN** an episode is exported, imported into a fresh profile and exported again
- **THEN** voice, delivery, character, text, portrait reference and recording survive
- **AND** importing a cue without metadata does not synthesize or rewrite signatures
