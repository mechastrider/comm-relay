## MODIFIED Requirements

### Requirement: Two fixed greeting definitions are independently configurable
Interactive Reactions SHALL expose independent disabled-by-default instructions for the new and returning viewer events. The selected host generates and voices each enabled reaction through the moderated AI queue.

#### Scenario: Fresh installation
- **WHEN** a new profile is created
- **THEN** both automatic reactions are disabled

#### Scenario: Independent enablement
- **WHEN** the operator enables only returning-viewer greetings
- **THEN** a newcomer does not trigger paid generation

#### Scenario: Upgrade from static greetings
- **WHEN** a profile contains an enabled static greeting
- **THEN** the definition and its media are preserved and the new host reaction awaits explicit enablement

### Requirement: First-ever greeting wins on a viewer's first eligible message
An identified canonical viewer's first ordinary chat message ever SHALL qualify for `new_viewer`; the same message MUST NOT also produce `returning_viewer`. A later session's first ordinary message SHALL qualify for `returning_viewer`. A qualifying message MUST produce at most one automatic greeting, and greeting qualification MUST NOT grant XP, append a command interaction event, or reply through a platform connector.

#### Scenario: Brand-new viewer
- **WHEN** an identified viewer sends their first ordinary message and both definitions are enabled
- **THEN** only the `new_viewer` reaction is eligible and no `returning_viewer` alert is emitted

#### Scenario: Known viewer in a new session
- **WHEN** the operator has started a new session and a previously known viewer sends their first ordinary message in it
- **THEN** only the enabled returning-viewer reaction can request a greeting

#### Scenario: Repeated ordinary message
- **WHEN** the same viewer sends another ordinary message in the same session
- **THEN** no additional automatic greeting is emitted

### Requirement: Recognized commands do not consume greeting eligibility
A chat line that matches an enabled command SHALL execute under the chat-command contract but MUST NOT set either ordinary-message greeting marker. Exact host commands SHALL also preserve ordinary-message qualification when disabled. Unknown bang lines retain ordinary-chat behavior.

#### Scenario: First line is hi command
- **WHEN** a viewer sends an enabled `!hi` and then their first ordinary message
- **THEN** the automatic greeting cannot supersede a reserved or dispatched greeting for the same viewer and session
