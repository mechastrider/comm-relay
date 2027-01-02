## ADDED Requirements

### Requirement: Explicit priority for whole-message reactions
An eligible viewer message matching a priority whole-message rule SHALL bypass first-word addressing and automatic greetings, retaining ordinary activity and consistent chat projection.

#### Scenario: A call sign begins with a name
- **WHEN** the configured priority phrase “Охотник Мороз” matches a viewer message
- **THEN** the system attempts one keyword reaction without a direct reply or fallback on refusal
- **AND** unrelated questions and explicit commands retain existing routing
