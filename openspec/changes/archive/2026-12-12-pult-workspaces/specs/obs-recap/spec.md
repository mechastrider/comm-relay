## MODIFIED Requirements

### Requirement: Overlay does not export images
The production recap page MUST NOT offer download, clipboard, or share controls. Image export belongs to the admin Recap tab. The Browser Source `html` and `body` MUST remain transparent aside from the themed recap composition.

#### Scenario: Hidden production source stays chrome-free
- **WHEN** OBS loads `/overlay/recap` while recap state is hidden
- **THEN** the entire Browser Source remains transparent
- **AND** no download control is present
