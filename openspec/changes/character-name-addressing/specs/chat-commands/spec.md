## ADDED Requirements

### Requirement: First-word character addresses
The system SHALL match an enabled primary name or alias at the start of trimmed chat, case-insensitively and exactly, followed by whitespace, comma, colon or exclamation and a nonempty message. It SHALL retain explicit command routing including deprecated character bindings.

#### Scenario: Mobile punctuation
- **WHEN** a viewer writes “Джейк,как дела?” or “джейк как дела?”
- **THEN** Jake receives only “как дела?” once

#### Scenario: Ordinary conversation
- **WHEN** the name stands alone, is disabled, occurs later or only matches a prefix
- **THEN** no direct interaction is created

#### Scenario: Activity
- **WHEN** a named address qualifies for activity
- **THEN** it counts once with normal XP limits and consumes greeting eligibility without another greeting, keyword or phrase reaction
- **AND** legacy commands keep their existing activity behavior
