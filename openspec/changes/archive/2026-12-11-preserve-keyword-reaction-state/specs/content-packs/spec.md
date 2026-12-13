## MODIFIED Requirements

### Requirement: Portable keyword reaction rules
Host content SHALL carry ordered keyword rule definitions, phrase groups, operator instructions, typo settings and character or emotion references. The pack SHALL include dependent characters and their media under normal dependency selection. Exports and imports SHALL preserve the enabled state of each rule.

#### Scenario: Restore keyword reactions on another profile
- **WHEN** an operator exports host content and imports it on a fresh profile
- **THEN** rule order, enabled states, phrases, performer and permitted emotions survive a subsequent export

#### Scenario: Apply older host content
- **WHEN** the incoming host record omits the keyword rule field
- **THEN** importing the record preserves existing local keyword rules
