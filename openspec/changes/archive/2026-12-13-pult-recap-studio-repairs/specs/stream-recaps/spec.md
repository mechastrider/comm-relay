## ADDED Requirements

### Requirement: Achievement artwork in session recaps
Session detail and new snapshots SHALL include the optional local icon_asset filename of each eligible achievement. The first capture SHALL freeze that reference. The admin, OBS recap and share image SHALL show available artwork alongside the achievement while preserving the viewer identity.

#### Scenario: Configured icon
- **WHEN** an announced achievement with an icon appears in a captured recap
- **THEN** the captured group carries the local filename and its presentations show the image

#### Scenario: Legacy or missing artwork
- **WHEN** a stored group has no icon or the referenced file is unavailable
- **THEN** the viewer and achievement text remain readable without a broken image or a historical rewrite
