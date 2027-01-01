## MODIFIED Requirements

### Requirement: Global generation speed and optional verification
Chat Completions SHALL omit unset service tier and reasoning effort. The profile SHALL default secondary verification off for both existing and new installations. These settings SHALL stay outside content packs.

#### Scenario: Single pass
- **WHEN** secondary verification is off
- **THEN** preparation checks the original and both outputs together before local validation and any synthesis, for all addressed, viewer, automatic and preview requests

#### Scenario: Independent classification
- **WHEN** verification is enabled and preparation returns allow or review
- **THEN** direct OpenAI uses the configured Decisions model and falls back once to full verification on a recoverable error if fallback is enabled, while other providers use full verification directly
- **AND** no check lowers the severity of the initial decision, and rejected, skipped and approved jobs do not trigger another check

#### Scenario: Provider limits
- **WHEN** Decisions reports exhausted quota, an invalid key or rate limiting
- **THEN** the system respects provider pause or backoff, requests review and skips the full request

#### Scenario: Operator recovery
- **WHEN** full verification fails on an otherwise live request
- **THEN** the OBS messages dock offers the exact prepared result with a reason for manual review and existing approval, rejection and error recovery controls
- **AND** preview returns review without synthesis, and history distinguishes attempts and their timings

#### Scenario: Direct OpenAI profile
- **WHEN** an operator edits the direct OpenAI text provider
- **THEN** the operator can select or type a Decisions model and toggle fallback independently of enabling secondary review
- **AND** absent settings use gpt-6-luna and enabled fallback, and history records the resolved model

#### Scenario: Paid Decisions test
- **WHEN** an operator confirms a saved direct OpenAI Decisions test via POST /api/ai-messages/test with profile decisions
- **THEN** one synthetic classification uses the LLM endpoint and key even when secondary review is off, without stream data, fallback, synthesis or publication
- **AND** the dialog shows progress, timing or failure with explicit retry and the server rejects this test for other endpoints

#### Scenario: No fallback
- **WHEN** Decisions fails and fallback is disabled
- **THEN** the prepared candidate requires manual approval in the OBS messages dock with the same context and recovery controls as full verification failure, and a preview returns review without synthesis
