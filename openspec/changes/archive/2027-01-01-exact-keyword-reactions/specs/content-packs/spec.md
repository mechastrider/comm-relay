## ADDED Requirements

### Requirement: Portable exact keyword settings
Host transfers SHALL preserve exact_match and priority_over_names with the existing ordered rules and references.

#### Scenario: Mixed generations
- **WHEN** a pack contains priority exact rules and legacy rules without either field
- **THEN** the former retain both flags and the latter retain ordinary matching through import and re-export
