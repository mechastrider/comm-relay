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
The system SHALL evaluate enabled ordered groups of words or phrases locally. Each group SHALL require one whole-token alternative. Exact matches SHALL prevail over approximate ones. Optional typo matching SHALL allow one edit per phrase on configured words of at least five characters and suppress ambiguous approximate rules. Commands, hidden messages, marked bot messages and AI messages SHALL be ineligible.

#### Scenario: An ordinary message mentions two required topics
- **WHEN** a viewer mentions a character and an age expression in either order
- **THEN** the winning enabled rule submits the full original message to its pinned character, subject to provider readiness and admission limits
- **AND** preparation may choose silence, consuming one attempt and producing no audio or alert

#### Scenario: A rule is busy or over budget
- **WHEN** its previous job is pending, the configured interval has not elapsed or the configured number of admissions occurred in the preceding hour
- **THEN** the system skips that background request before provider work and gives queued explicit interactions priority

#### Scenario: Configure keyword limits in Interactive Settings
- **WHEN** an operator saves a minimum interval (0–3600 seconds) and rolling hourly maximum (1–3600 attempts)
- **THEN** each rule independently uses those limits and counts silent decisions, retaining recent attempts when the limits change
- **AND** profiles missing the settings default to 60 seconds and 10 attempts per hour

#### Scenario: Scan and edit reactions
- **WHEN** an operator opens Host reaction
- **THEN** compact built-in and keyword lists show the trigger, performer and enabled state, with keyword rules in priority order
- **AND** opening a row edits only that reaction in a dialog, with collapsible emotions and private rehearsal where applicable
- **AND** reordering operates from the list, cancel discards the draft, a failed save retains it and successful editing restores focus to the row

#### Scenario: Rehearse an operator draft
- **WHEN** the operator checks a sample
- **THEN** the free check shows the matching rule and words, and a separately confirmed private rehearsal may return silence or a moderated response using only permitted character emotions

#### Scenario: Review a keyword answer in OBS
- **WHEN** a keyword candidate needs review
- **THEN** the messages dock exposes the source message, rule, performer and candidate with revision-checked approval, rejection, confirmation and failure recovery
- **AND** the original ordinary message remains visible in the chat overlay
