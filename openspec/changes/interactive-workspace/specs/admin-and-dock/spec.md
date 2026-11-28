## ADDED Requirements

### Requirement: Interactive workspace and OBS decision queue
Operators SHALL manage viewer speech, characters, commands and the review queue from Interactive. Settings SHALL contain the LLM and TTS provider connections. Existing links to experimental settings and Audience Commands SHALL open the corresponding Interactive page.

#### Scenario: Review from OBS
- **WHEN** an actionable message has scrolled out of the OBS messages dock
- **THEN** the queue button opens the operator queue in the same dock and an operator can inspect, approve, reject, cancel, explicitly retry or resume as applicable
- **AND** actions use the same revision and state as the admin queue
