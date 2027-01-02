## ADDED Requirements

### Requirement: AI moderation profiles
The system SHALL apply family, standard (default), adult_no_obscenity or bounded custom guidance to preparation, verification and isolated text checks. Never allow obscene language or real-person insults.

#### Scenario: Live stream
- **WHEN** a voice question fails moderation
- **THEN** the dock reports its target and cause privately and keeps uncertain results actionable until resolved
- **AND** only the newest address by creation time can show a notice, even if an older check finishes later
- **AND** applying the dock locale refreshes the notice and waiting text without reopening a dismissed notice or restarting its timer

#### Scenario: Recovery and isolation
- **WHEN** the operator checks a phrase with a saved character
- **THEN** moderation preview reports verdict and stage without synthesis, history, broadcasts or cooldowns
- **AND** denylist rejection takes precedence over model stages in preview and history
