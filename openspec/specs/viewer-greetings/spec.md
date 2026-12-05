# Viewer Greetings

## Purpose

Define configurable automatic alerts for a canonical viewer's first-ever ordinary message and first ordinary message in a confirmed stream session.

## Requirements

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

### Requirement: Eligibility is consumed without retroactive delivery
The system SHALL persist first-ever and current-session ordinary-message markers when the qualifying message is committed, whether the applicable greeting is enabled, the viewer is excluded, or delivery cannot reach an overlay. Enabling a definition or removing a viewer exclusion later MUST NOT replay a previously consumed greeting.

#### Scenario: Enable after first message
- **WHEN** `new_viewer` is disabled for a viewer's first ordinary message and the operator enables it afterward
- **THEN** the system does not greet that viewer as new on a later message

#### Scenario: No alert receiver
- **WHEN** a qualifying greeting is enabled but no production alert client is connected
- **THEN** the eligibility marker remains consumed and the greeting is not replayed after a client connects

### Requirement: Recognized commands do not consume greeting eligibility
A chat line that matches an enabled command SHALL execute under the chat-command contract but MUST NOT set either ordinary-message greeting marker. Exact host commands SHALL also preserve ordinary-message qualification when disabled. Unknown bang lines retain ordinary-chat behavior.

#### Scenario: First line is hi command
- **WHEN** a viewer sends an enabled `!hi` and then their first ordinary message
- **THEN** the automatic greeting cannot supersede a reserved or dispatched greeting for the same viewer and session

### Requirement: Canonical identity and viewer exclusion govern greetings
Greeting eligibility SHALL be tracked for the canonical viewer across all linked platform identities. A canonical viewer with `greetings_disabled` true MUST consume eligibility without emitting automatic greetings. A merge MUST preserve the union of both viewers' first-ever and current-session markers and MUST preserve exclusion when either side was excluded.

#### Scenario: Linked identity changes platform
- **WHEN** a canonical viewer already greeted on Twitch sends their first message through a linked YouTube identity in the same session
- **THEN** no second greeting is emitted

#### Scenario: Excluded technical account
- **WHEN** a viewer with `greetings_disabled` true sends a qualifying ordinary message
- **THEN** no greeting is emitted and a later message does not replay it
