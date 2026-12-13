## ADDED Requirements

### Requirement: Conversational stance for keyword reactions
Live and preview keyword prompts SHALL frame ordinary chat as overheard conversation. The character SHALL be instructed to follow the selected rule, offer a brief in-character aside when appropriate and stay silent otherwise.

#### Scenario: A question is meant for someone else
- **WHEN** a keyword matches a question addressed to another participant
- **THEN** the prompt discourages answering on that participant's behalf or revealing the trigger
- **AND** requests skip if no natural aside fits
