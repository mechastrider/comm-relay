# character-scenes Specification

## Purpose
Perform scripted conversations and continue them through direct addresses.

## Requirements

### Requirement: Prepare an episode
Operators SHALL order episodes, scenes and cues, assign present characters including silent witnesses, set private knowledge, world context and streamer and viewer roles. Viewers default to in-world participants.
#### Scenario: Edit one scene at a time
- **WHEN** an operator selects a scene in the episode tree
- **THEN** the editor offers script, participants and context tabs and shows one selected cue editor
- **AND** narrow layouts provide a way back to the list
- **AND** leaving a dirty record offers save, discard or stay
#### Scenario: Prepare a revised performance
- **WHEN** an operator edits one line, emotion or voice
- **THEN** they can regenerate stale or missing local recordings or replace one take, retain unchanged recordings, audition and rehearse without live effects
- **AND** ready playback requires no provider
#### Scenario: Listen to one recording
- **WHEN** an operator listens from a cue row or the selected cue editor
- **THEN** the editor stays usable, the playing take can be stopped, and choosing another cue or playing another take stops the previous sound
- **AND** completion or failure resets the controls without closing a live scene or requiring dismissal
- **AND** a local preference, off by default, can audition a new take after individual generation but never after a batch, even a batch of one
#### Scenario: Rehearse locally
- **WHEN** an operator rehearses a saved script
- **THEN** the cue list follows the current step, pause preserves playback position and remaining delays, and manual checkpoints wait for confirmation
- **AND** stop, completion and playback failure release the editor automatically with distinct completion and error feedback
#### Scenario: Navigate and edit during rehearsal
- **WHEN** an operator selects a cue row during local rehearsal
- **THEN** playback seeks to that step while preserving pause and the editor follows the step
- **WHEN** the operator presses Escape, stops or focuses an editable cue field
- **THEN** local playback ends with the current cue selected and the field accepts the first edit
- **AND** choosing another scene, episode, tab or workspace stops playback and navigates immediately
- **AND** a bordered rehearsal bar distinguishes playback, pause and manual waits without requiring motion
#### Scenario: Seek during local rehearsal
- **WHEN** an operator selects the previous or next step
- **THEN** the current audio or delay is cancelled and the adjacent step starts from its beginning, preserving pause until the operator continues
- **AND** manual checkpoints wait for confirmation or another seek
- **AND** unavailable directions are disabled at the boundaries and the controls expose localized names and hover and keyboard focus tooltips
### Requirement: Conduct a performance
The messages dock SHALL expose selection, readiness, current and next cues, progress, private prompts, pause, resume, advance, replay, open without playback, partial discussion and close with feedback and recoverable errors.
#### Scenario: Wait for the streamer
- **WHEN** playback reaches an action or streamer cue after a timed pause
- **THEN** it waits for confirmation and only confirmed streamer content enters the transcript
- **AND** ending early for discussion retains completed lines while closing deactivates context
#### Scenario: Finish playback in the dock
- **WHEN** playback reaches the end of the script
- **THEN** the dock indicates script completion with discussion still open and reserves scene closure feedback for the close action
### Requirement: Exclusive presentation
Prepared lines SHALL use existing banners and monitored sound respecting monitor settings, cancellation and timing. Ordinary chat remains visible throughout holds.
#### Scenario: Receive an award during a pause
- **WHEN** a reward occurs during playback or waiting
- **THEN** progression continues, presentation waits by default and resumes after playback
- **AND** background speech, reactions, greetings and addresses cannot interrupt and transient noise is skipped
### Requirement: Shared discussion
Only direct questions to present characters SHALL use episode and scene context, roles, that character's private notes, performed transcript and bounded attributed exchanges across viewers and streamer.
#### Scenario: Another witness answers
- **WHEN** a viewer asks a silent participant about a previous streamer exchange
- **THEN** the witness receives that exchange without other private notes or ordinary chat
- **AND** the operator can disable viewer questions
#### Scenario: Leave the scene
- **WHEN** closing, starting a new stream or restarting
- **THEN** active context is cleared and scene exchanges stay out of ordinary chat

### Requirement: Consistent operator control
The local server SHALL expose the library and readiness through GET /api/scenes and live state through GET /api/scenes/status. POST /api/scenes/save and POST /api/scenes/generate SHALL require the current library revision. POST /api/scenes/control SHALL check the live revision before applying an action.
#### Scenario: Another dock advances first
- **WHEN** a dock submits a control for a previous cue
- **THEN** the server refuses the stale action without advancing again
- **AND** the dock can refresh and retry with the current cue
#### Scenario: Resume or stop a performance
- **WHEN** an operator resumes after pausing
- **THEN** the interrupted cue restarts from the beginning
- **AND** a persisted speech stop cancels the performance and prevents another start until speech resumes
#### Scenario: Protect private context
- **WHEN** a scene participant replies with detailed provider capture enabled
- **THEN** the server keeps call metrics without saving the scene request trace
- **AND** public presentation frames omit private notes and unperformed cues

### Requirement: Episode continuity and compact controls
The dock SHALL keep playback actions in one sticky icon row with accessible labels and tooltips, and present an explicit next scene action in discussion.
#### Scenario: Advance within an episode
- **WHEN** a scene ends or the operator enters discussion early
- **THEN** the operator can inspect the next title and private description and start it in one action
- **AND** missing audio or failed preflight preserves discussion and the last scene never starts another episode
#### Scenario: Seek
- **WHEN** moving between steps
- **THEN** pause is preserved and rewinding removes script entries from the destination onward without removing discussion
#### Scenario: Resume episode memory
- **WHEN** another scene of the same episode starts during this stream
- **THEN** previous performed lines and attributed discussions are available under separate budgets, without prior private notes
- **AND** closing deactivates context, manual reset clears the episode and new stream or restart clears all episodes
#### Scenario: Recorded participants
- **WHEN** a cast member is script-only
- **THEN** their lines play and enter history but they cannot answer direct requests in this scene and are omitted from the dock discussion roster and external voice catalogue
#### Scenario: Single speaker
- **WHEN** presenting a script line or a reply without a visible question
- **THEN** show the speaker once with the spoken text and preserve attribution for visible questions

### Requirement: Background scene recording
The server SHALL serialize paid single-line and scene-only missing-take requests with live speech. Live work has priority between recordings. Browser navigation SHALL NOT interrupt recording. Queue state is local to the profile and excluded from packs and public clients.
#### Scenario: Prepare several scenes
- **WHEN** an operator queues missing lines from a scene or explicitly records one line
- **THEN** the admin shows progress, per-line states and pause, resume, cancel, retry and dismiss actions, with a shortcut from other workspaces
- **AND** an identical pending cue is not charged twice, changed or deleted lines are skipped, unrelated edits and completed takes survive concurrent saves
- **AND** only an opted-in single request may autoplay while its cue remains selected
#### Scenario: Recover without implicit charges
- **WHEN** recording fails or the app restarts
- **THEN** individual errors allow later items to run, provider outages, quota and authorization errors pause dispatch and failures require explicit retry
- **AND** remaining work resumes only on operator request after restart, interrupted requests never automatically repeat
- **AND** pause or cancellation allows the active request to finish and retains completed audio
#### Scenario: Live operator isolation
- **WHEN** the OBS messages dock conducts a scene
- **THEN** recording stays private and silent, the live operator retains existing controls and no additional recording decision is needed in OBS

### Requirement: External dialogue during scene playback
Authenticated status SHALL expose only scene title, phase, one-based step and count for an open scene. Exclusive playback SHALL report scene_busy with ready false and reject new otherwise valid calls with HTTP 409 scene_busy.
#### Scenario: Recover from a blocked call
- **WHEN** a scene is playing, paused or waiting
- **THEN** the messages dock indicates its phase without opening the scene panel and briefly highlights new external scene refusals without audio or focus changes
- **AND** discussion restores normal admission checks without replaying refused calls

### Requirement: Scene lifecycle controls
The system SHALL require a choice to drain or cancel outstanding work on close, replacement and reset. Distinguish viewer restrictions, closing and script occupancy.

#### Scenario: Live stream
- **WHEN** the operator chooses to wait with pending reviews
- **THEN** the dock keeps review actions available, blocks new admissions and performs the transition after resolution and playback

#### Scenario: Recovery and isolation
- **WHEN** a stale dock closes a scene after a new question arrived
- **THEN** the action conflicts without losing the question and the dock refreshes counts before retry

### Requirement: Recording compatibility
A take SHALL match on character, exact text, resolved voice and delivery. A portrait-only edit with equivalent speech settings SHALL preserve audio.
#### Scenario: Compatible visual edit
- **WHEN** a portrait changes during or after recording without changing effective speech inputs
- **THEN** the take remains usable and missing-only generation skips it
- **AND** unavailable artwork blocks live presentation while preserving local audition
#### Scenario: Accept a previous recording
- **WHEN** an operator finishes listening to an outdated take and confirms the displayed differences
- **THEN** keep the file and bind it to the current inputs without synthesis
- **AND** reject stale revisions, changed targets and invalid files without replacing the take

### Requirement: Script portrait selection
The editor SHALL preview spoken cue portraits and support enlargement and keyboard selection from a searchable gallery.
#### Scenario: Select a new emotion
- **WHEN** an author searches by description or ID
- **THEN** show matching images, current selection, delivery and recording compatibility when known
- **AND** selection updates the draft and row thumbnail without paid work or public playback
#### Scenario: Missing artwork
- **WHEN** a portrait cannot load
- **THEN** show a placeholder and allow the author to select a replacement
