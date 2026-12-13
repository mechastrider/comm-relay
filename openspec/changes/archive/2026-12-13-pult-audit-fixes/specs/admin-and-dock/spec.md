## ADDED Requirements

### Requirement: Concurrent settings edits
The admin SHALL apply changed settings fields to the fresh configuration and preserve unrelated edits, including fields on the same page. Conflicting edits SHALL retain input and report the conflict.

#### Scenario: Another operator changes activity XP
- **WHEN** an operator saves a name after another client has changed XP
- **THEN** the new name and the other client's XP survive

#### Scenario: Stale conditional write
- **WHEN** the public configuration changes after the client reads its validator and before it posts with If-Match
- **THEN** the server rejects the stale write without changing settings

### Requirement: Editing continuity in Pult
The admin SHALL guard replacement of a dirty route by a direct fragment link, retain in-progress edits across layout and live filter changes, expose validation errors at their fields and warn about unannounced assignments on unload or desktop exit.

#### Scenario: Failed guarded save
- **WHEN** save on navigation fails validation
- **THEN** the editor stays open and the first erroneous field is revealed and focused after the prompt closes

#### Scenario: Compact editor and filtered article
- **WHEN** a progression draft becomes compact or an edited article stops matching a search
- **THEN** editing continues without losing the input or prompting to leave the same record

### Requirement: Compact Pult control access
The admin SHALL keep save feedback, platform problems, selected tabs and preview controls accessible across breakpoints. Settings search SHALL include localized field labels and proxy instructions SHALL match supported platforms.

#### Scenario: Narrow operator dock
- **WHEN** the dock is 300 CSS pixels wide
- **THEN** the author and every action remain visible and usable
- **AND** resolving a queued decision returns keyboard focus to chat without contacting desktop-only bindings in a browser dock
