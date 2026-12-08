## ADDED Requirements

### Requirement: Portable keyword reaction rules
Host content SHALL carry ordered keyword rule definitions, phrase groups, operator instructions, typo settings and character or emotion references. The pack SHALL include dependent characters and their media under normal dependency selection. Imported definitions SHALL be inactive.

#### Scenario: Restore keyword reactions on another profile
- **WHEN** an operator exports host content and imports it on a fresh profile
- **THEN** rule order, phrases, performer and permitted emotions survive a subsequent export, and automatic keyword reactions require explicit activation

#### Scenario: Apply older host content
- **WHEN** the incoming host record omits the keyword rule field
- **THEN** importing the record preserves existing local keyword rules
