## MODIFIED Requirements

### Requirement: Optional keyword reactions to ordinary chat
The system SHALL evaluate enabled ordered groups of words or phrases locally. Each group SHALL require one whole-token alternative. All eligible rules SHALL be considered together. Optional typo matching SHALL allow one edit per phrase on configured words of at least five characters and identify approximate candidates. Commands, hidden messages, marked bot messages and AI messages SHALL be ineligible.

#### Scenario: An ordinary message mentions two required topics
- **WHEN** a viewer mentions a character and an age expression in either order
- **THEN** one model request receives the original message and all local candidates with their instructions, matched phrases, match quality and eligible performers and images
- **AND** the model selects one rule and prepares its moderated response, or stays silent; list order breaks relevance ties
- **AND** unknown rules, performers or images outside the chosen rule are rejected before synthesis or publication

#### Scenario: Shared keyword budget and pause
- **WHEN** a background decision starts
- **THEN** it consumes one request from a rolling hourly budget shared across all rules, including silent decisions and provider failures
- **AND** after dispatching a keyword reaction the system skips new matches during the shared pause without queueing or provider calls
- **AND** a silent decision does not start the pause, private previews do not consume either limit, and explicit requests retain priority

#### Scenario: Configure keyword limits in Interactive Settings
- **WHEN** an operator saves a pause (0–3600 seconds) and rolling hourly maximum (1–3600 requests)
- **THEN** all rules use those values and retain in-process usage across edits
- **AND** new and upgraded profiles without these shared settings default to 30 seconds and 20 requests per hour; legacy per-rule values are ignored

#### Scenario: Scan and edit reactions
- **WHEN** an operator opens Host reaction
- **THEN** compact built-in and keyword lists show the trigger, performer and enabled state, with keyword rules in priority order
- **AND** opening a row edits only that reaction in a responsive detail pane, with collapsible emotions and private rehearsal where applicable
- **AND** reordering operates from the list, cancel discards the draft, a failed save retains it and successful editing restores focus to the row

#### Scenario: Rehearse an operator draft
- **WHEN** the operator checks a sample
- **THEN** the free check shows each matching rule, matched words and exact or approximate match quality, and a separately confirmed private rehearsal shows silence or the selected rule and its moderated response using only permitted character emotions

#### Scenario: Review a keyword answer in OBS
- **WHEN** a keyword candidate needs review
- **THEN** the messages dock exposes the source message, rule, performer and candidate with revision-checked approval, rejection, confirmation and failure recovery
- **AND** the original ordinary message remains visible in the chat overlay
