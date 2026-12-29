## ADDED Requirements

### Requirement: Interpret spoken streamer addresses
Character reply prompts SHALL account for possible speech recognition errors in streamer addresses while retaining original input for moderation.

#### Scenario: Recognizable term
- **WHEN** a streamer addresses a character during or outside scene discussion
- **THEN** the model is instructed to silently interpret clear transcription errors using available context and preserve negation, numbers and orders

#### Scenario: Ambiguous report
- **WHEN** plausible readings would materially change the answer
- **THEN** the model is instructed to clarify briefly in character without inventing events

#### Scenario: Typed viewer message
- **WHEN** a viewer addresses the same character
- **THEN** streamer transcription guidance is absent
