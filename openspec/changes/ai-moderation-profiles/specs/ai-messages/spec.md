## ADDED Requirements

### Requirement: AI moderation profiles
The system SHALL apply family, standard (default), adult_no_obscenity or bounded custom guidance to preparation, verification and isolated text checks. Never allow obscene language or real-person insults.

#### Scenario: Live stream
- **WHEN** a voice question fails moderation
- **THEN** the dock reports its target and cause privately and keeps uncertain results actionable until resolved

#### Scenario: Recovery and isolation
- **WHEN** the operator checks a phrase with a saved character
- **THEN** the existing preview action accepts kind moderation, reports stage and verdict, and skips synthesis, history, broadcasts and cooldowns
