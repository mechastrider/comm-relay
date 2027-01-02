# Implementation Slices
## Slice: Prepare portable episodes
- [x] 1.1 Model episodes, validate and round trip content with media.
- [x] 1.2 Generate and reuse local takes with stale detection.
## Slice: Conduct and discuss
- [x] 2.1 Schedule cues and support interruption and reset through local actions.
- [x] 2.2 Gate background activity and synchronize banner and monitor playback.
- [x] 2.3 Isolate and share addressed discussion with explicit witnesses.
## Slice: Operator surfaces
- [x] 3.1 Build the editor and local rehearsal.
- [x] 3.2 Add dock controls and document operation.
## Gate: qa
- [x] Q.1 Execute QA matrix and record limitations.
## Gate: review
- [x] R.1 Review integrated changes and address findings.
## Gate: distribution-readiness
- [x] D.1 Verify embedded build and upgrade defaults.
## Slice: Episode continuity
- [x] 4.1 Persist script-only participant IDs in portable scenes and filter live addresses.
- [x] 4.2 Keep bounded episode memory across transitions and rewind script steps while paused.
- [x] 4.3 Compact the dock, support manual next scene and remove empty question headers.
- [x] 4.4 Signal pending reviews in the messages dock without leaving the active scene.
- [x] 4.5 Let rehearsal yield to editing and navigation, retain the current cue and support direct row seeking and Escape.
## Slice: Background recordings
- [x] 5.1 Queue single takes and scene batches in the existing worker with live priority and explicit recovery.
- [x] 5.2 Keep completed media when saving unrelated edits and invalidate stale work.
- [x] 5.3 Expose queue controls, per-line state and the shell shortcut. Keep autoplay local to a selected single request.
- [x] 5.4 Verify concurrent edits, failures, navigation, cancellation and server restart.

- [x] 5.5 Distinguish external scene occupancy and signal rejected calls in the OBS messages dock.
