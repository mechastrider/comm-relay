## ADDED Requirements

### Requirement: Portable dictionary records

V2 packs SHALL transfer shared dictionary definitions, switches and independently synchronized articles with stable IDs through Settings and CLI. Selecting a dictionary SHALL include its articles.

#### Scenario: Portable dictionary records
- **WHEN** importing a dictionary-only pack and exporting it from a fresh profile
- **THEN** enabled states, article IDs, parent references, aliases and text survive the round trip
- **AND** absent source records preserve local definitions
