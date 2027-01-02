## ADDED Requirements

### Requirement: Global generation speed and optional verification
Chat Completions SHALL omit unset service tier and reasoning effort. The profile SHALL default secondary verification off for both existing and new installations. These settings SHALL stay outside content packs.

#### Scenario: Single pass
- **WHEN** secondary verification is off
- **THEN** preparation checks the original and both outputs together before local validation and any synthesis, for all addressed, viewer, automatic and preview requests

#### Scenario: Independent classification
- **WHEN** verification is enabled and preparation returns allow or review
- **THEN** direct OpenAI uses a GPT-6 Luna Decisions choice and falls back once to full verification on a recoverable error, while other providers use full verification directly
- **AND** no check lowers the severity of the initial decision, and rejected, skipped and approved jobs do not trigger another check

#### Scenario: Provider limits
- **WHEN** Decisions reports exhausted quota, an invalid key or rate limiting
- **THEN** the system respects provider pause or backoff, requests review and skips the full request

#### Scenario: Operator recovery
- **WHEN** full verification fails on an otherwise live request
- **THEN** the OBS messages dock offers the exact prepared result with a reason for manual review and existing approval, rejection and error recovery controls
- **AND** preview returns review without synthesis, and history distinguishes attempts and their timings

## MODIFIED Requirements

### Requirement: Three-way moderation checks original and prepared content
The system SHALL reject profanity and insults of real people in original or prepared text. Game-character banter without profanity SHALL be permitted. The moderation result SHALL be allow, reject or review, with a concise reason for rejection or review. Review SHALL represent model-reported semantic uncertainty, not an uncalibrated confidence threshold. Reject SHALL dominate review, which SHALL dominate allow. Technical errors MUST fail closed and MUST NOT be treated as approval.

#### Scenario: Forbidden original
- **WHEN** a viewer includes profanity that could be removed by rewriting
- **THEN** the entire request is rejected and no paid TTS or banner occurs

#### Scenario: Ambiguous target
- **WHEN** no check rejects but a check cannot determine whether an insult targets a real person
- **THEN** the exact prepared result enters operator review without synthesis and without blocking other jobs

#### Scenario: Unsafe prepared output
- **WHEN** preparation or optional verification detects forbidden content or changed meaning
- **THEN** no synthesis or publication occurs; forbidden content is rejected and meaning uncertainty requires review

### Requirement: Bounded asynchronous admission and processing
All viewers with a stable identity SHALL be eligible regardless of level. Admission SHALL atomically enforce capacity and cooldowns before spending. Only admitted requests consume cooldown, including later rejections. Counts SHALL use Unicode scalar values excluding speech tags. Oversized input and audio MUST be rejected without truncation.

#### Scenario: Default processing limits
- **WHEN** an operator has not customized limits
- **THEN** defaults are 300 input and 600 display/spoken characters, 30 seconds audio, 60 seconds viewer cooldown, 10 seconds global interval, one active job, three waiting jobs and ten reviews
- **AND** delivery expires after 90 seconds, review after five minutes, each LLM call times out after 15 seconds and TTS after 30 seconds

#### Scenario: Concurrent flood
- **WHEN** multiple viewers submit while the queue is full or the global interval has not elapsed
- **THEN** excess requests receive a local status without external API work and ordinary chat continues

#### Scenario: Duplicate connector delivery
- **WHEN** the same stable source-message identity is received again
- **THEN** it cannot cause another paid job or banner

### Requirement: Replaceable providers and validated output
The OpenAI-compatible Chat Completions profile SHALL support base URL, model, credential reference, output mode and timeout, and optional tier and reasoning settings. ElevenLabs SHALL use a separate model and per-character voices. Local validation MUST cover all modes. Unsupported schema MUST yield an actionable error without downgrade. Speech directions SHALL stay outside display text and use provider syntax with explicit neutral fallback.

#### Scenario: Speech model selection
- **WHEN** initializing a new TTS profile
- **THEN** the default model is `eleven_v4`
- **AND** operators can retain or enter another model ID, with delivery tags supported for v4, v4 Turbo and v3

#### Scenario: Compatible proxy
- **WHEN** an operator selects an OpenRouter, RouterAI or Polza preset and a supported model
- **THEN** the same Chat Completions contract is used with that profile's URL/key/model
- **AND** model-specific capabilities are validated instead of assumed from the provider name

#### Scenario: Truncated response
- **WHEN** the provider returns incomplete JSON, refusal, invalid IDs or an oversized result
- **THEN** the request fails without TTS or publication

#### Scenario: Explicit LLM connection test
- **WHEN** an operator confirms the paid LLM connection test
- **THEN** the system makes one Chat Completions request using the saved model, credential and output mode, and validates a synthetic JSON acknowledgement without using the character catalog or stream context
- **AND** schema errors identify the expected field and validation rule in the dialog and no test content is published

#### Scenario: Paid connection test reports its outcome in place
- **WHEN** an operator confirms a paid LLM or TTS test
- **THEN** the confirmation dialog shows that the request is running and prevents duplicate submission
- **AND** it shows the result in the same dialog, with explicit dismissal after success and an explicit paid retry after failure

### Requirement: Operator status and private diagnostics
Browser and desktop admin SHALL offer settings, review and recent jobs with accessible loading, empty, paused, failure and expiry states. Status SHALL distinguish dispatched from confirmed playback. The system SHALL retain local audit records for seven days, bounded to 1,000 records, with explicit clear history. Missing costs SHALL remain unknown. General logs MUST exclude raw text and credentials; stage metrics SHALL use bounded labels. No external platform reply SHALL be sent.

#### Scenario: Inline review during a stream
- **WHEN** a message in the main operator feed or OBS messages dock awaits review
- **THEN** its row presents the prepared spoken text, moderation reason and approve/reject actions for the displayed revision
- **AND** pending review details stay off audience-facing overlays

#### Scenario: Restart recovery
- **WHEN** admin reconnects after server restart
- **THEN** it loads the local job history with interrupted jobs canceled and no replay controls that silently spend money

#### Scenario: Secret visibility
- **WHEN** an operator loads settings, exports configuration or views an error
- **THEN** no provider credential value is exposed

### Requirement: Character reply previews are isolated and bounded
Saved-character previews SHALL apply the same configured moderation as live messages and synthesize an allowed reply or phrase, even with chat participation disabled. They SHALL enforce live text, denylist and audio limits, share the provider slot and respect backoff. Previews MUST NOT enqueue production jobs, broadcast, persist audio or consume cooldowns. Selecting an emotion SHALL constrain the catalog and resolve its voice locally.

#### Scenario: Rehearse a reply in Studio
- **WHEN** the operator selects the character reply sample in the Studio alert preview
- **THEN** the isolated alert frame plays a timed dialogue in the selected theme and dimensions without provider setup
- **AND** an explicitly confirmed saved-character rehearsal can replace the sample with its allowed response, presentation and audio
- **AND** replay reuses the result locally without another provider call or live broadcast

#### Scenario: Successful local preview
- **WHEN** valid input and a configured character are submitted with no provider work active
- **THEN** the caller receives verified text, selected image, bounded audio and duration
- **AND** no production event or job is created

#### Scenario: Rejected, busy or canceled preview
- **WHEN** moderation requires review or rejects a reply
- **THEN** the caller receives the decision and reason without audio or a live approval action
- **WHEN** another provider operation is active or input is invalid
- **THEN** the request fails before spending
- **WHEN** the request is canceled or configuration changes during processing
- **THEN** stale results are not returned and the provider slot is released

### Requirement: Addressed dialogue memory

The system SHALL select up to the configured count and UTF-8 byte budget of prior dispatched exchanges for the same stable viewer, character ID and stream session. It SHALL preserve chronological order and remove oldest whole pairs to respect the budget. Defaults SHALL be three pairs and 3,000 bytes including the per-pair allowance. A count of zero SHALL turn dialogue memory off.

#### Scenario: Viewer follows up through an alias
- **WHEN** a viewer addresses the same character through another trigger during the stream
- **THEN** preparation and any enabled independent verification use the same selected exchanges
- **AND** the job records the selection

#### Scenario: Session changes or history is cleared
- **WHEN** the operator starts a new stream or clears completed history
- **THEN** subsequent requests exclude the previous conversation, while restarting within the same stream preserves retained exchanges

### Requirement: Optional chat context for addressed replies

The system SHALL offer independent controls for exact Twitch quotes and recent chat. Both SHALL default to disabled. The recent message lookback SHALL be configurable and SHALL default to 60 seconds. Both forms of chat context SHALL use a separate byte budget from dialogue memory. Context SHALL include authors and text of eligible messages from the same chat and stream session before the triggering message. Hidden, deleted, command and service messages SHALL be ineligible.

#### Scenario: A Twitch viewer replies to a retained message
- **WHEN** exact quoting is enabled and Twitch identifies an eligible message still available locally
- **THEN** preparation and any enabled independent verification include that quote
- **AND** the recent chat excerpt is omitted

#### Scenario: The exact quote is unavailable or disabled
- **WHEN** recent chat is enabled and the character request has no eligible exact quote
- **THEN** preparation and any enabled independent verification include up to the configured number of eligible recent messages in chronological order within the saved lookback and separate byte budget

#### Scenario: Inspect context in the OBS Messages dock
- **WHEN** the operator opens the context for an addressed reply in the existing OBS Messages dock
- **THEN** the dock shows selected exchanges and any exact quote or recent messages with authors
- **AND** any load failure can be retried from the same disclosure

### Requirement: Shared character dictionaries

Operators SHALL be able to edit shared dictionaries, their enabled state and articles with aliases. Addressed replies SHALL use bounded local lexical retrieval from enabled dictionaries, tolerating typos in long names. Preparation and optional verification SHALL share a reference snapshot visible in private job details and the messages dock.

#### Scenario: Shared character dictionaries
- **WHEN** a viewer asks a follow-up about a previous subject with dialogue memory enabled
- **THEN** the most recent dispatched exchange for that viewer, character and session can contribute articles that still exist in enabled dictionaries

#### Scenario: An alias has several meanings
- **WHEN** enabled articles match the same token span equally well
- **THEN** the reply receives each distinct matching article within the shared reference budget and uses context to distinguish possible meanings
- **AND** an exact full name suppresses a shorter alias contained within it

### Requirement: Conversational stance for character commands
The system SHALL instruct the character to respond briefly in character as the viewer's direct conversation partner during preparation and any enabled verification, including character reply previews.

#### Scenario: Command contains a keyword
- **WHEN** a viewer addresses a character by command with a question containing a configured keyword
- **THEN** the character is instructed to answer the viewer directly even if the topic also matches a keyword rule
