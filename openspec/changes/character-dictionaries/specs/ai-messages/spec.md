## ADDED Requirements

### Requirement: Shared character dictionaries

Operators SHALL be able to edit shared dictionaries, their enabled state and articles with aliases. Addressed replies SHALL use bounded local lexical retrieval from enabled dictionaries, tolerating typos in long names. Preparation and verification SHALL share a reference snapshot visible in private job details and the messages dock.

#### Scenario: Shared character dictionaries
- **WHEN** a viewer asks a follow-up about a previous subject with dialogue memory enabled
- **THEN** the most recent dispatched exchange for that viewer, character and session can contribute articles that still exist in enabled dictionaries
