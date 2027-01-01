# AI Messages

## Purpose

Safely prepare and voice arbitrary viewer messages through configurable external providers when providers and character media are configured.

## Requirements

### Requirement: Preserve viewer content and select approved presentation
For viewer speech through !say the system SHALL correct spelling and punctuation without creative rewriting or changing meaning. It SHALL retain readable display text and separately expand speech abbreviations/numbers. It MUST select a character and compatible image from the operator-approved catalog and resolve voice/media locally. It MUST NOT execute the selected catalog command or accept arbitrary model-provided paths, URLs or voice identifiers.

#### Scenario: Correct and expand
- **WHEN** a viewer submits an allowed phrase containing `2 млн C-Bills`
- **THEN** the display may retain that readable notation and speech expands it into words without inventing a character reply
- **AND** only approved character/image bindings are used

#### Scenario: Invalid selection
- **WHEN** a model selects an unknown or incompatible image or a referenced asset disappears
- **THEN** the job fails without synthesis or publication rather than substituting an unrelated asset

### Requirement: Three-way moderation checks original and prepared content
The system SHALL reject obscene profanity (including disguised forms) and insults of real people in original or prepared text. Game-character banter without profanity SHALL be permitted. The moderation result SHALL be allow, reject or review, with a concise reason for rejection or review. Review SHALL indicate model-reported semantic uncertainty. Reject SHALL dominate review, which SHALL dominate allow. Technical errors MUST fail closed and MUST NOT be treated as approval.

#### Scenario: Forbidden original
- **WHEN** a viewer includes profanity that could be removed by rewriting
- **THEN** the entire request is rejected and no paid TTS or banner occurs

#### Scenario: Ambiguous target
- **WHEN** no check rejects but a check cannot determine whether an insult targets a real person
- **THEN** the exact prepared result enters operator review without synthesis and without blocking other jobs
- **AND** an uncalibrated confidence threshold alone MUST NOT trigger review

#### Scenario: Unsafe prepared output
- **WHEN** preparation or optional verification detects forbidden content or changed meaning
- **THEN** no synthesis or publication occurs; forbidden content is rejected and meaning uncertainty requires review

### Requirement: Review approves an immutable result once
Operators SHALL see original/display/spoken text, character, image and reason before approving or rejecting. Approval SHALL apply only to the exact current revision, once, within five minutes by default. Approved work SHALL get a fresh delivery deadline and enter bounded processing without another rewrite. Invalid schema/media or explicit rejection MUST NOT be overridable as review. Full queues SHALL leave the review pending and return a recoverable conflict.

#### Scenario: Double approval
- **WHEN** two clients approve the same review revision
- **THEN** only one synthesis job is admitted and the other client receives a stale-state conflict

#### Scenario: Review expires
- **WHEN** its deadline passes without approval
- **THEN** the item becomes expired and later approval cannot synthesize it

### Requirement: Bounded asynchronous admission and processing
All viewers with a stable identity SHALL be eligible regardless of level. Admission SHALL atomically enforce capacity and cooldowns before spending. Only admitted requests consume cooldown, including later rejections. Counts SHALL use Unicode scalar values excluding speech tags. Oversized input and audio MUST be rejected without truncation.

#### Scenario: Default processing limits
- **WHEN** an operator has not customized limits
- **THEN** defaults are 300 input and 600 display/spoken characters, 30 seconds audio, 60 seconds viewer cooldown, 10 seconds global interval, one ordinary active job, three ordinary waiting jobs and ten reviews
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

### Requirement: Budget failures and lifecycle never replay paid work
The system MUST NOT automatically retry paid calls or fall back to another provider/key. Authentication and confirmed exhausted quota SHALL pause admission until explicit resume. Temporary rate limits SHALL use bounded backoff without replaying failed calls. Disable, new stream, cancellation and shutdown SHALL invalidate pending jobs and late responses. Restart SHALL cancel nonterminal jobs rather than resume them. No previous alert SHALL replay on reconnect.

#### Scenario: Ambiguous timeout
- **WHEN** a synthesis call times out after possible provider execution
- **THEN** the job fails without an automatic second paid request

#### Scenario: Disabled during synthesis
- **WHEN** the feature is disabled before a late synthesis response arrives
- **THEN** the result is discarded and pending/current AI playback is canceled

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

### Requirement: Operator diagnosis and explicit retry
Technical job failures SHALL produce a warning in the ordinary session log with job ID, stage, elapsed time, configured provider/model, bounded cause and queue impact. Available HTTP status, safe request ID and schema field/rule SHALL be included. Provider bodies, viewer text and credentials MUST be excluded. History SHALL explain the stage, cause and queue impact.

#### Scenario: Operator retries a transient failure
- **WHEN** the operator selects the paid retry action on an eligible failed job with the current revision and unchanged configuration while the service can accept work
- **THEN** the same job is queued once with a fresh deadline and undergoes full moderation again
- **AND** stale requests, permanent failures, moderation refusals and previously dispatched jobs cannot be retried

### Requirement: Direct character replies
An enabled exact character command SHALL generate one moderated answer from its bound character. The alert SHALL identify the viewer, address and character response, and synthesize only the response. Viewer speech through !say SHALL retain its meaning-preserving behavior.

#### Scenario: Address a character
- **WHEN** a viewer addresses a configured character
- **THEN** preparation uses that character and the current message, and selects approved artwork
- **AND** both input and output pass moderation before speech synthesis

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

### Requirement: Built-in speech readiness and persistent stop
Interactive Settings SHALL show speech readiness. Paid admission requires configured providers and eligible media. Incomplete setup SHALL allow unrelated saves. Existing conflicts with either trigger keep their route until renamed, and new conflicts MUST be rejected. Stop SHALL persist and cancel pending work and playback while retaining character bindings. Resume SHALL validate readiness.

#### Scenario: Discover viewer speech in the command catalog
- **WHEN** an operator opens Interactive Settings on a clean profile
- **THEN** the page shows readiness and provides access to provider settings

#### Scenario: Stop across restart
- **WHEN** the operator stops speech in admin or the OBS dock and restarts
- **THEN** new AI requests remain stopped until explicit resume
- **AND** canceled jobs and playback do not replay

### Requirement: Attributed banners and public request lifecycle
AI banners SHALL identify the viewer and speaker, showing the quote alongside the named response for replies. Public chat SHALL show one lifecycle row independent of command hiding. Pending and rejected rows SHALL hide unchecked text. Approved viewer text SHALL survive TTS failure and history restoration. Rejections and errors SHALL have distinct text and styling. Operators retain original text and recovery actions.

#### Scenario: A long viewer message receives a character reply

- **WHEN** a reply banner presents the dialogue
- **THEN** the portrait occupies the left column beside both messages, with the viewer name and quote above the named answer on the right
- **AND** the quote shows up to two visual lines with an ellipsis on overflow while the answer uses the existing text fitting behavior

#### Scenario: Moderation then synthesis failure
- **WHEN** a request passes moderation but synthesis fails
- **THEN** public chat shows the approved viewer text and a synthesis failure indicator
- **AND** a rejected request instead shows only a rejection indicator

#### Scenario: Reload after a character reply
- **WHEN** chat restores a completed addressed request
- **THEN** its row contains the approved viewer address, not the character response

#### Scenario: Status arrives out of order
- **WHEN** a status precedes its source message or repeats
- **THEN** one row is updated without duplicate final delivery or TTL extension

### Requirement: Configurable time to read voiced banners
The operator SHALL be able to set a shared 0–60 second hold for viewer speech and character reply banners in Interactive → Settings. Missing configuration defaults to four seconds.

#### Scenario: Character finishes speaking
- **WHEN** a two-second reply is dispatched with a seven-second hold
- **THEN** the banner timer runs for nine seconds and audio starts immediately

### Requirement: Explain AI admission refusals
Viewer chat and operator message rows SHALL distinguish a viewer cooldown, a shared interval, a full queue and provider backoff. Admission refusals SHALL produce an ordinary-level log with a bounded cause and the remaining wait when known. Logs SHALL exclude viewer names, request text, credentials and raw provider errors.

#### Scenario: Long status in an operator message row
- **WHEN** an AI message in the app or OBS dock has a long status
- **THEN** the complete status wraps below the message text, independently of the author and action controls

#### Scenario: Diagnose a refusal from the OBS messages dock
- **WHEN** another viewer submits a request during the shared interval
- **THEN** the dock and viewer chat identify the shared interval
- **AND** the session log identifies the message and remaining wait without debug mode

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

### Requirement: Private job inspection
The operator SHALL be able to inspect historical context and call metrics in job details. Recording of provider request bodies SHALL require explicit activation, reset on restart, expire after 24 hours and omit HTTP credentials and binary audio.

#### Scenario: Review in the OBS Messages dock
- **WHEN** the operator opens a pending job in the dock
- **THEN** the immutable conversation and candidate are available before approval or rejection, with existing status and failure recovery

#### Scenario: Inspect paid calls
- **WHEN** the operator opens a recorded job in admin history
- **THEN** provider calls display their stage, model, timing, outcome, available usage and captured bodies without repeating paid work

### Requirement: Portable AI character packs

The content-pack CLI SHALL export a saved character catalog, its visual assets and presentation, command bindings, and optional host reactions and context without provider settings, credentials or runtime history in v2. The CLI SHALL continue to accept existing packs that contain commands and greetings.

#### Scenario: Restore a character catalog on another PC
- **WHEN** an operator applies a pack with portable characters to a new profile
- **THEN** the CLI restores the character catalog, referenced portraits, command bindings, and explicitly selected host content
- **AND** applying the pack again updates matching IDs without duplicates

#### Scenario: Preview an import into an existing profile
- **WHEN** an operator dry-runs a pack import into an existing profile
- **THEN** the CLI reports the character decisions and detects missing assets and character command conflicts without modifying that profile
- **AND** an actual import preserves shared AI settings and imports v1 shared settings only when explicitly requested

#### Scenario: Import a character-only pack
- **WHEN** a schema-v1 pack contains a nonempty portable character catalog and omits static commands
- **THEN** the CLI validates and imports the characters with their portrait voice overrides
- **AND** a pack containing neither commands nor characters is rejected

### Requirement: Provider pause recovery during setup
The admin SHALL distinguish a successful provider connection from a pause requiring operator resume.

#### Scenario: Provider is reachable after a credential failure
- **WHEN** a paid connection test succeeds while admission requires explicit resume
- **THEN** the result reports the pause and links to the queue
- **AND** a character preview blocked by a provider pause explains how to resume and links to the queue without contacting a provider

#### Scenario: Operator resumes from the messages dock
- **WHEN** the operator opens the existing queue in the OBS messages dock after fixing the provider
- **THEN** the queue displays its state and offers explicit resume with success or failure feedback.

### Requirement: Operator recovery for cooldown refusals

The service SHALL expose the end time of a personal or global cooldown refusal. Live and the messages dock SHALL show the reason and countdown and keep the skipped status after expiry. Operators MAY submit a recent refused speech or addressed reply through POST /api/ai-messages/force. The service SHALL bypass only the cooldown checks and admit at most one job per source.

#### Scenario: Operator workflow

- **WHEN** a viewer speech request is refused by the global interval
- **THEN** the dock identifies the interval, counts down and offers Speak now
- **AND** a successful operator submission reserves a single ordinary moderated job

### Requirement: Viewer name pronunciation

The system SHALL keep the display name intact, normalize the speech candidate, omit unsafe names and instruct the model to skip uncertain pronunciations. The viewer editor SHALL support a local pronunciation override and isolated audio preview.

#### Scenario: Operator workflow

- **WHEN** an operator saves a pronunciation for a viewer with linked identities
- **THEN** speech preparation uses the operator form for that viewer
- **AND** preview plays privately without creating a live job

### Requirement: Shared character dictionaries

Operators SHALL be able to edit shared dictionaries, their enabled state and articles with aliases. Addressed replies SHALL use bounded local lexical retrieval from enabled dictionaries, tolerating typos in long names. Preparation and optional verification SHALL share a reference snapshot visible in private job details and the messages dock.

#### Scenario: Shared character dictionaries
- **WHEN** a viewer asks a follow-up about a previous subject with dialogue memory enabled
- **THEN** the most recent dispatched exchange for that viewer, character and session can contribute articles that still exist in enabled dictionaries

#### Scenario: An alias has several meanings
- **WHEN** enabled articles match the same token span equally well
- **THEN** the reply receives each distinct matching article within the shared reference budget and uses context to distinguish possible meanings
- **AND** an exact full name suppresses a shorter alias contained within it

### Requirement: Readable historical message details

Admin history SHALL identify the selected job by time, final status and available character identity and portrait, compare original and banner text, and show distinct spoken text. It SHALL present provider attempts in recorded order with stage, model, timing and outcome. Saved LLM messages SHALL be readable in role order alongside the recorded result and original JSON.

#### Scenario: Inspect a completed reply
- **WHEN** an operator opens a completed character reply in history
- **THEN** its selected portrait and available texts appear above expandable provider calls
- **AND** opening a captured call shows its saved request and result without another provider request

#### Scenario: Inspect an incomplete record
- **WHEN** a historical record lacks a portrait or a capture, or contains a failed attempt
- **THEN** available message content and metrics remain readable and recorded failure information is prominent

### Requirement: Conversational stance for character commands
The system SHALL instruct the character to respond briefly in character as the viewer's direct conversation partner during preparation and any enabled verification, including character reply previews.

#### Scenario: Command contains a keyword
- **WHEN** a viewer addresses a character by command with a question containing a configured keyword
- **THEN** the character is instructed to answer the viewer directly even if the topic also matches a keyword rule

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

### Requirement: AI speech stress marks
The shared prompt SHALL request plain Russian speech with ё where pronounced and expanded numbers and abbreviations. It SHALL instruct the model to preserve operator-supplied stress marks and exact viewer pronunciations without introducing stress marks itself. CommRelay SHALL preserve combining acute marks in returned speech. Stop-word matching SHALL ignore acute marks.

#### Scenario: Ordinary speech
- **WHEN** preparing a Russian reply such as "Принял. Проверю звено."
- **THEN** the model receives no instruction to disambiguate homographs by adding accents
- **AND** the prompt asks it to leave stress placement to the synthesizer by default

#### Scenario: Operator pronunciation
- **WHEN** the model returns "Ива́н, прове́рь ещё два звена." with stress marks on a name and a verb
- **THEN** review and synthesis retain both marks and ё
- **AND** the banner and recorded scene takes remain unchanged

#### Scenario: Recovery and isolation
- **WHEN** a stop word contains an added acute accent
- **THEN** the same denylist entry still matches and the word is never synthesized

### Requirement: AI dialogue priority
The system SHALL reserve one parallel generation slot and one waiting place for accepted streamer addresses. Finish active playback, defer lower priority speech through preparation and the follow-up window.

#### Scenario: Live stream
- **WHEN** a streamer speaks through the external API while a viewer reply plays
- **THEN** the viewer finishes first and the host reply takes the next speech slot, followed by a three-second window measured from audio end

#### Scenario: Recovery and isolation
- **WHEN** a participating player disconnects or fails during a reply
- **THEN** release that player without replay, preserve other players and time out missing confirmations

#### Scenario: Local operator preferences
- **WHEN** the operator configures moderation and dialogue
- **THEN** settings search indexes both sections and v1 character export excludes both settings objects

### Requirement: Scene admission feedback
Viewer and operator rows SHALL distinguish script occupancy, questions disabled and discussion closing with localized terminal warnings.

#### Scenario: Viewer questions disabled
- **WHEN** a viewer addresses a participant during a restricted discussion
- **THEN** the row explains the restriction without disclosing operator details

### Requirement: AI reaction explanations
The system SHALL keep matched ranges and chosen rule in private history and highlight only chosen matches in operator chat.

#### Scenario: Live stream
- **WHEN** multiple rules match and one is selected
- **THEN** the dock identifies its original words and the private history distinguishes candidates from selection

#### Scenario: Recovery and isolation
- **WHEN** a historical record lacks offsets
- **THEN** show saved attribution without recomputing matches

#### Scenario: History navigation
- **WHEN** an operator follows a rule or source link
- **THEN** the top-level admin responds to query changes and explains missing rules or messages outside the chat buffer

### Requirement: Manage natural character addresses
Operators SHALL opt into one-word Unicode names unique across characters including existing speaker names. The editor SHALL suggest a name, recommend natural examples, mark existing bang bindings deprecated and allow disabling them without creating new bindings. The system SHALL count natural and legacy usage locally.

#### Scenario: Shared character identity
- **WHEN** names or legacy bindings address the same character
- **THEN** moderation, memory, cooldowns and message projection use the same character and viewer
- **AND** Live and the OBS messages dock retain review, retry and status feedback

#### Scenario: Named speech
- **WHEN** a viewer uses a configured alias as the speaker token after !say
- **THEN** the eligible speaker voices the remaining phrase without generating a reply

#### Scenario: Upgrade
- **WHEN** a character has only old commands
- **THEN** those commands retain their state and natural chat stays disabled until explicitly enabled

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

### Requirement: Speech delivery modes
The operator SHALL be able to select ordinary custom-model file synthesis, v4 dialogue HTTP streaming, v4 Turbo single-turn dialogue WebSocket or Flash v2.5 speech HTTP streaming for viewer and host replies. The service MUST moderate first and MUST NOT reconnect or retry a paid submission automatically.

#### Scenario: Intermittent host speech
- **WHEN** a Turbo utterance is approved
- **THEN** one connection sends one voice and one line, requests close, drains final audio and disconnects without idle keep-alives

#### Scenario: Existing profile
- **WHEN** the mode is absent
- **THEN** preserve the configured model and wait for complete validated audio

### Requirement: Shared progressive speech
The application and OBS SHALL share one bounded generation, respect the playback queue, volume, monitor switch and cancellation, and support 100, 250, 500 or 1000 ms of initial audio. Full file playback SHALL remain selectable.

#### Scenario: Early start
- **WHEN** enough playable frames arrive for an eligible live reply
- **THEN** both clients may start before synthesis ends and the banner holds after playback
- **AND** audio beyond the configured limit is withheld and interrupted streams stop without replay

#### Scenario: Paid diagnostic
- **WHEN** the operator confirms a saved profile test
- **THEN** show timing and offer local replay without a second request or broadcast
- **AND** expose measured stage timing and submitted character counts for live speech

#### Scenario: Settings and isolated transport
- **WHEN** configuring `ai_messages.tts` for direct or compatible endpoints
- **THEN** `speech_mode` is empty for ordinary, `stream` for v4, `turbo` for v4 Turbo or `flash` for Flash v2.5
- **AND** `wait_for_complete` disables progressive playback and omitted `buffer_ms` means 250 ms
- **AND** model selection, charges, buffering, truncation and the single-turn connection are explained in settings
- **AND** POST /api/ai-messages/test with profile tts and Accept application/x-ndjson may return private base64 MP3 chunk records followed by a result or bounded error. Other successful TTS tests return a single JSON result including audio for replay.

#### Scenario: Live transport
- **WHEN** an early alert is dispatched with `streaming` and `hold_ms`
- **THEN** the existing sound_file asset URL serves a growing MP3 to each reader from the beginning
- **AND** players use MediaSource when supported, otherwise native audio buffering, and release the alert after audio completion plus the hold
- **AND** fully prepared recordings, level attachments and already queued files retain their existing timing
