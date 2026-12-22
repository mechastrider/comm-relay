## Context
Viewer memory is per character and interlocutor. A performance instead establishes shared facts.
## Goals / Non-Goals
Replay static cues offline. Do not generate dialogue until directly addressed.
## Component / Process / IPC Boundaries
React owns drafts and local rehearsal. Go owns validated profile writes, speech synthesis and one active snapshot. Dock uses GET status and POST actions. Only public presentation travels to playback clients.
## State and Event Flow
Idle → playing ↔ paused or waiting → discussion → idle. Opening directly uses the completed script. Skip and early finish exclude unfinished cues. Repeat replaces the current script and preserves discussion. Time follows measured audio duration.
## Threading / Async / Cancellation
Serialize transitions, invalidate old timer callbacks and stale controls. Generate one take per request outside the lock and compare inputs before committing. Cancel output on pause and close.
## Security and Trust Boundaries
Use media basenames, validate pack dependencies and reject invalid cues. Send only the addressed witness's notes. Treat exchanges as untrusted dialogue data.
## Decisions and Alternatives
Use episode records for atomic order and context, with explicit order between records. Keep bounded shared exchanges separate from immutable performed facts. Defer important presentations and drop transient events to avoid a speech backlog.
## Risks / Trade-offs
Browser playback has device latency. Server timers avoid advancing twice with multiple OBS sources. Restart loses unsaved discussion by design.
## Migration / Rollout / Rollback
Optional profile fields and v2 section. Back up profiles before downgrading.
## Open Questions
None blocking.

## Interface details
Library writes use an opaque content revision. A single generation request identifies a cue by ID and returns the updated library. Batch generation commits each completed take independently. The dock polls the live revision and sends play, open, pause, resume, continue, skip, discuss, viewers or close. Replay uses play after discussion begins. A global speech stop ends playback.

The hub signals scene_hold before each cue and sends the existing alert envelope with a scene marker for each spoken line. Clients clear the current splash, audio sources and transient queues. During holds the hub buffers up to 20 award, contract and progression notifications in arrival order, matching the alert scheduler's queue capacity. Overflow increments the WebSocket drop counter. scene_end releases the queue. Settings can discard award or progression presentations independently. Timers use measured duration plus 150 ms for local media startup. Late clients join at the next cue.

The model receives the last 500 confirmed script entries within 64,000 bytes and up to 48 most recent complete exchanges within 48,000 bytes of dialogue text and names. The private active_scene object is injected only into the generation and verification requests. Existing local job records keep their own question and answer, with scene exchanges excluded from ordinary memory. Detailed trace capture skips these requests.

Use the existing control revision for previous, skip, reset and explicit play of the next scene. Keep bounded script and discussion buffers per episode in process memory, keyed by stable IDs. Replay replaces that scene's script. Keep script_only as an optional subset of cast in the portable episode. No runtime memory travels with packs.
