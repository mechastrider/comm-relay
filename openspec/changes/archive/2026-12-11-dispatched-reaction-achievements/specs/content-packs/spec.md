## ADDED Requirements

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
