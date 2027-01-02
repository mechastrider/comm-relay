# Character Host Reactions

## Purpose

Define host casting, dynamic character reactions and encounter-level delivery.

## Requirements

### Requirement: Character casting and interaction routing
The system SHALL persist the selected host, choose this host for enabled fixed reactions, preserve dialogue memory only for addressed conversations, and pin a named speech participant before paid work.

#### Scenario: Operator changes host
- **WHEN** an enabled exact GG command arrives after a host change
- **THEN** the new host generates the response using the existing reaction instruction

#### Scenario: Viewer names a speaker
- **WHEN** a speech request starts with a known case-insensitive chat name
- **THEN** only the remaining text is voiced by that eligible character, or a local rejection explains why

### Requirement: Shared greeting reservation
The system SHALL admit at most one concurrent greeting per canonical viewer and confirmed session, preserve success after dispatch and release unsuccessful reservations.

#### Scenario: Greeting awaits review
- **WHEN** another manual or automatic greeting qualifies during review
- **THEN** the system skips that input without replay

### Requirement: Operator setup and review
The system SHALL provide Characters, Reactions, Queue and Settings, isolated character previews and complete review in the OBS messages dock.

#### Scenario: Review in OBS
- **WHEN** a host reaction needs moderation
- **THEN** the dock shows the source, viewer, performer and candidate, accepts approval or rejection, and confirms the result or shows recovery

### Requirement: Safe profile transition
The system SHALL retain legacy artwork, bindings and history, retire static chat alerts and leave new paid reactions disabled on legacy profile load or import.

#### Scenario: Operator edits a character look
- **WHEN** the operator adds or replaces a portrait
- **THEN** the editor accepts an uploaded image and manages its identifier automatically without offering legacy commands as image sources

#### Scenario: Old alert supplies a portrait
- **WHEN** a profile references legacy alert artwork
- **THEN** the character retains its portrait independently of command activation

#### Scenario: Operator deletes a character with saved chat commands
- **WHEN** the operator opens deletion confirmation for a character who is not the selected host
- **THEN** the dialog lists all of that character's saved chat commands, including disabled legacy aliases
- **AND** confirmation removes the character and those bindings in the same cast update and retains other characters, their bindings, and uploaded media
- **AND** cancellation leaves the cast and bindings intact

### Requirement: Emotion-specific delivery
The system SHALL select an emotion within the chosen character's catalog and use its voice override when present, otherwise the character's main voice, for every live and private performance.

#### Scenario: Operator auditions an emotion
- **WHEN** an operator selects an emotion and previews a phrase
- **THEN** the preview uses that emotion's portrait, configured delivery and locally resolved voice without publishing a live job, updating dialogue or reserving a greeting

### Requirement: Optional greeting encounter context
Each greeting reaction SHALL independently allow the operator to enable qualitative context from previous participating streams. The host SHALL receive only familiarity and return-after-break signals, alongside its configured greeting instruction. A greeting SHALL proceed if encounter history is unavailable.

#### Scenario: Familiar viewer returns after a break
- **WHEN** an opted-in greeting is admitted after three or more previous participating streams spanning at least fourteen days since the first and the viewer last participated at least fourteen days and two completed streams ago
- **THEN** the job captures regular familiarity and a return-after-break signal, excluding activity in the current stream
- **AND** the host may acknowledge one detail without referring to ranks, exact statistics or reasons for absence

#### Scenario: Private rehearsal
- **WHEN** an operator previews the draft greeting for a first encounter, regular viewer or return after a break
- **THEN** the selected host rehearses with synthetic viewer data and the draft instruction through private preview, respecting paid-provider confirmation
- **AND** the production queue, overlays and real viewer history are unaffected

### Requirement: Optional keyword reactions to ordinary chat
The system SHALL evaluate enabled ordered groups of words or phrases locally. Each group SHALL require one whole-token alternative. All eligible rules SHALL be considered together. Optional typo matching SHALL allow one edit per phrase on configured words of at least five characters and identify approximate candidates. Commands, hidden messages, marked bot messages and AI messages SHALL be ineligible.

#### Scenario: An ordinary message mentions two required topics
- **WHEN** a viewer mentions a character and an age expression in either order
- **THEN** one model request receives the original message and all local candidates with their instructions, matched phrases, match quality and eligible performers and images
- **AND** the model selects one rule and prepares its moderated response, or stays silent; list order breaks relevance ties
- **AND** unknown rules, performers or images outside the chosen rule are rejected before synthesis or publication

#### Scenario: Shared keyword budget and pause
- **WHEN** a background decision starts
- **THEN** it consumes one request from a rolling hourly budget shared across all rules, including silent decisions and provider failures
- **AND** after dispatching a keyword reaction the system skips new matches during the shared pause without queueing or provider calls
- **AND** a silent decision does not start the pause, private previews do not consume either limit, and explicit requests retain priority

#### Scenario: Configure keyword limits in Interactive Settings
- **WHEN** an operator saves a pause (0–3600 seconds) and rolling hourly maximum (1–3600 requests)
- **THEN** all rules use those values and retain in-process usage across edits
- **AND** new and upgraded profiles without these shared settings default to 30 seconds and 20 requests per hour; legacy per-rule values are ignored

#### Scenario: Scan and edit reactions
- **WHEN** an operator opens Host reaction
- **THEN** compact built-in and keyword lists show the trigger, performer and enabled state, with keyword rules in priority order
- **AND** opening a row edits only that reaction in a responsive detail pane, with collapsible emotions and private rehearsal where applicable
- **AND** reordering operates from the list, cancel discards the draft, a failed save retains it and successful editing restores focus to the row

#### Scenario: Rehearse an operator draft
- **WHEN** the operator checks a sample
- **THEN** the free check shows each matching rule, matched words and exact or approximate match quality, and a separately confirmed private rehearsal shows silence or the selected rule and its moderated response using only permitted character emotions

#### Scenario: Review a keyword answer in OBS
- **WHEN** a keyword candidate needs review
- **THEN** the messages dock exposes the source message, rule, performer and candidate with revision-checked approval, rejection, confirmation and failure recovery
- **AND** the original ordinary message remains visible in the chat overlay

### Requirement: Keyword rule authoring limits

A keyword rule SHALL allow 1–32 phrase alternatives per group and an instruction of 1–2000 characters. Settings and content pack transfers SHALL use these limits when validating rules.

#### Scenario: Save a longer keyword rule
- **WHEN** an operator saves a keyword rule with 18 phrase alternatives in a group and a 1064-character instruction and its other fields are valid
- **THEN** the rule is saved with all alternatives and the full instruction
- **AND** importing or exporting the rule preserves those values

### Requirement: Conversational stance for keyword reactions
Live and preview keyword prompts SHALL frame ordinary chat as overheard conversation. The character SHALL be instructed to follow the selected rule, offer a brief in-character aside when appropriate and stay silent otherwise.

#### Scenario: A question is meant for someone else
- **WHEN** a keyword matches a question addressed to another participant
- **THEN** the prompt discourages answering on that participant's behalf or revealing the trigger
- **AND** requests skip if no natural aside fits

### Requirement: Whole-message keyword rules
The editor and service SHALL support optional exact_match with one group of full alternatives, no typo matching and optional priority_over_names. Both flags default off. Free checks, private previews and admission SHALL share matching. Priority SHALL require exact mode.

#### Scenario: Check a full alternative
- **WHEN** a viewer writes an alternative with changed case, whitespace or trailing sentence punctuation
- **THEN** the rule matches and retains the original matched spelling and offsets
- **AND** extra words, internal punctuation changes, typos and explicit commands do not match

#### Scenario: Competing keyword rules
- **WHEN** enabled priority alternatives match the complete input
- **THEN** only the first matching priority rule supplies the candidate and allowed images
- **AND** normal keyword limits, moderation, possible silence and OBS review still apply

#### Scenario: An address shadows a draft
- **WHEN** a draft sample matches both a non-priority keyword and a configured first-word address
- **THEN** the free check returns shadowed_by_name and the editor warns that live chat will use the address
