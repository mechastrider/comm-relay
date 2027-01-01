## ADDED Requirements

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
