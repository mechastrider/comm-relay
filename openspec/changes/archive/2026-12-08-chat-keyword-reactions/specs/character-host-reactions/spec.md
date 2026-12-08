## ADDED Requirements

### Requirement: Optional keyword reactions to ordinary chat
The system SHALL evaluate enabled ordered groups of words or phrases locally. Each group SHALL require one whole-token alternative. Exact matches SHALL prevail over approximate ones. Optional typo matching SHALL allow one edit per phrase on configured words of at least five characters and suppress ambiguous approximate rules. Commands, hidden messages, marked bot messages and AI messages SHALL be ineligible.

#### Scenario: An ordinary message mentions two required topics
- **WHEN** a viewer mentions a character and an age expression in either order
- **THEN** the winning enabled rule submits the full original message to its pinned character, subject to provider readiness and admission limits
- **AND** preparation may choose silence, consuming one attempt and producing no audio or alert

#### Scenario: A rule is busy or over budget
- **WHEN** its previous job is pending, the configured interval has not elapsed or the configured number of admissions occurred in the preceding hour
- **THEN** the system skips that background request before provider work and gives queued explicit interactions priority

#### Scenario: Configure keyword limits in Interactive Settings
- **WHEN** an operator saves a minimum interval (0–3600 seconds) and rolling hourly maximum (1–3600 attempts)
- **THEN** each rule independently uses those limits and counts silent decisions, retaining recent attempts when the limits change
- **AND** profiles missing the settings default to 60 seconds and 10 attempts per hour

#### Scenario: Scan and edit reactions
- **WHEN** an operator opens Host reaction
- **THEN** compact built-in and keyword lists show the trigger, performer and enabled state, with keyword rules in priority order
- **AND** opening a row edits only that reaction in a dialog, with collapsible emotions and private rehearsal where applicable
- **AND** reordering operates from the list, cancel discards the draft, a failed save retains it and successful editing restores focus to the row

#### Scenario: Rehearse an operator draft
- **WHEN** the operator checks a sample
- **THEN** the free check shows the matching rule and words, and a separately confirmed private rehearsal may return silence or a moderated response using only permitted character emotions

#### Scenario: Review a keyword answer in OBS
- **WHEN** a keyword candidate needs review
- **THEN** the messages dock exposes the source message, rule, performer and candidate with revision-checked approval, rejection, confirmation and failure recovery
- **AND** the original ordinary message remains visible in the chat overlay
