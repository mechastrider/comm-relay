## MODIFIED Requirements

### Requirement: Theme picking is visual
The essential theme control SHALL present each selectable overlay theme as a labeled visual choice, not as the only appearance of a long unlabeled list of engineering names. Each choice MUST expose the theme's accessible name. Selecting a theme MUST update the draft preview.

#### Scenario: Choose cockpit popups
- **WHEN** the operator activates the MW5 Mercs theme choice
- **THEN** the Studio preview uses theme `cockpit_popups` in the draft
- **AND** the choice is identifiable by accessible name as well as appearance

#### Scenario: Read theme choices at compact width
- **WHEN** the Studio inspector is compact or viewed at 200% zoom
- **THEN** theme cards retain a readable label of at least the interface caption size, a visible selected mark, and a usable touch target

#### Scenario: Preserve an archived theme
- **WHEN** a preset already uses `cockpit_panel`
- **THEN** Studio identifies the current choice as archived and retains its rendering
- **AND** other presets can select Default, Text only, MW5 Mercs, G-Rebels or Polar Night

#### Scenario: Discuss a custom theme
- **WHEN** the operator opens the separate contact action in the theme grid
- **THEN** a dismissible dialog offers Telegram and GitHub Issues and describes channel-specific themes and builds
- **AND** closing it returns focus to the action and preserves the draft and preview

## ADDED Requirements

### Requirement: About presents channel customization
About SHALL center its heading and readable panel, place the copy action next to the version, and share localized customization guidance and contact actions with Studio.

#### Scenario: Open contact options
- **WHEN** the operator views About on a desktop or narrow screen
- **THEN** they can read the invitation and open the Telegram support chat or the project GitHub Issues page
- **AND** an opening failure is reported beside the contact controls
