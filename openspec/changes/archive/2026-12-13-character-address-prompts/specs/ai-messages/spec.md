## ADDED Requirements

### Requirement: Conversational stance for character commands
The system SHALL instruct the character to respond briefly in character as the viewer's direct conversation partner during preparation and verification, including character reply previews.

#### Scenario: Command contains a keyword
- **WHEN** a viewer addresses a character by command with a question containing a configured keyword
- **THEN** the character is instructed to answer the viewer directly even if the topic also matches a keyword rule
