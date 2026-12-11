## ADDED Requirements

### Requirement: Optional phrase-triggered screen effects
An enabled effect action SHALL optionally listen to ordinary viewer messages using the local character keyword group and typo semantics. Hidden, service, bot, AI and bang messages SHALL be ineligible. A shared per-effect automatic pause (default 30 seconds) and active animation suppression SHALL skip repeats without queueing. Matching SHALL preserve ordinary chat classification.

#### Scenario: Celebrate in chat
- **WHEN** a viewer writes a matching greeting, including a permitted typo
- **THEN** the configured effect plays and the messages dock identifies it on the source message

#### Scenario: Check an unsaved rule
- **WHEN** the operator checks a sample in Interactive → Reactions → Viewer actions
- **THEN** the editor shows the matched words and exact or approximate status and offers an isolated animation preview

#### Scenario: Several actions match
- **WHEN** several enabled actions match a single ordinary message
- **THEN** the first available action in trigger order starts, skipping active or cooling effects
