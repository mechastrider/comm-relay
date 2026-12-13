## ADDED Requirements

### Requirement: Shared character dictionaries

Operators SHALL be able to edit shared dictionaries, their enabled state and articles with aliases. Addressed replies SHALL use bounded local lexical retrieval from enabled dictionaries, tolerating typos in long names. Preparation and verification SHALL share a reference snapshot visible in private job details and the messages dock.

#### Scenario: Shared character dictionaries
- **WHEN** a viewer asks a follow-up about a previous subject with dialogue memory enabled
- **THEN** the most recent dispatched exchange for that viewer, character and session can contribute articles that still exist in enabled dictionaries

#### Scenario: An alias has several meanings
- **WHEN** enabled articles match the same token span equally well
- **THEN** the reply receives each distinct matching article within the shared reference budget and uses context to distinguish possible meanings
- **AND** an exact full name suppresses a shorter alias contained within it
