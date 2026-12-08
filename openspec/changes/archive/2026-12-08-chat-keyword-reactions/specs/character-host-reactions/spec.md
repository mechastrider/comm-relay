## ADDED Requirements

### Requirement: Optional keyword reactions to ordinary chat
The system SHALL evaluate enabled ordered groups of words or phrases locally. Each group SHALL require one whole-token alternative. Exact matches SHALL prevail over approximate ones. Optional typo matching SHALL allow one edit per phrase on configured words of at least five characters and suppress ambiguous approximate rules. Commands, hidden messages, marked bot messages and AI messages SHALL be ineligible.

#### Scenario: An ordinary message mentions two required topics
- **WHEN** a viewer mentions a character and an age expression in either order
- **THEN** the winning enabled rule submits the full original message to its pinned character, subject to provider readiness and admission limits
- **AND** preparation may choose silence, consuming one attempt and producing no audio or alert

#### Scenario: A rule is busy or over budget
- **WHEN** its previous job is pending, the last attempt was under one minute ago or ten admissions occurred within the last running hour
- **THEN** the system skips that background request before provider work and gives queued explicit interactions priority

#### Scenario: Rehearse an operator draft
- **WHEN** the operator checks a sample
- **THEN** the free check shows the matching rule and words, and a separately confirmed private rehearsal may return silence or a moderated response using only permitted character emotions

#### Scenario: Review a keyword answer in OBS
- **WHEN** a keyword candidate needs review
- **THEN** the messages dock exposes the source message, rule, performer and candidate with revision-checked approval, rejection, confirmation and failure recovery
- **AND** the original ordinary message remains visible in the chat overlay
