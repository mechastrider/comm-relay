## ADDED Requirements

### Requirement: Viewer name pronunciation

The system SHALL keep the display name intact, normalize the speech candidate, omit unsafe names and instruct the model to skip uncertain pronunciations. The viewer editor SHALL support a local pronunciation override and isolated audio preview.

#### Scenario: Operator workflow

- **WHEN** an operator saves a pronunciation for a viewer with linked identities
- **THEN** speech preparation uses the operator form for that viewer
- **AND** preview plays privately without creating a live job
