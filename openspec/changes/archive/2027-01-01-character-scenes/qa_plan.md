# QA Plan
## Platform Matrix
Linux headless and Chromium, Windows Wails and OBS where available.
## Behavior and UI Scenarios
Prepare two speakers and a silent witness. Change a take, rehearse, run offline, wait, pause, skip, end early, discuss and replay. Check narrow dock and keyboard controls. Compare monitored and OBS audio with alerts during a hold.
## Filesystem / IPC / Permission / Lifecycle Scenarios
Missing file, stale control, new stream and restart. Check no private notes on public wire.
## Persistence Migration / Corruption / Recovery
Round trip v2 and verify old records and conflict handling.
## Install / Upgrade / Downgrade / Packaged-App Smoke
Build embedded server and open admin, dock and overlay.
## Automated Commands / Manual Setup / Fixtures
Go tests with race, lint, npm checks, focused browser tests and strict OpenSpec validation.
## Evidence and Explicit Skips
Record unavailable native surfaces in PR.

### Implementation evidence
- Linux headless Go suite passed. Focused race tests covered scene actions, timers, shared model requests, trace isolation, stop, portable media and the alert gate.
- Chromium exercised editor save, local rehearsal, a 390 px dock, automatic discussion, close, restart and offline WAV playback through the embedded server. Both the alert source and admin monitor reported one playing event and stopped on pause. Compared the editor to Dictionaries at desktop and narrow widths.
- Frontend type checks, lint, surface and unit tests, production build and Go lint v2.16.0 passed.
- Native OBS, Windows Wails, physical audio output, paid TTS and live model calls were unavailable or intentionally excluded. Test these separately before release. A real OBS check should include long effects active before the first cue and operator stop during playback.
- A 340 × 345 Chromium messages dock exercised a paused transport tooltip, early discussion, recorded speaker exclusion, private operator hint, explicit next scene, end of episode and confirmed history reset. Go race tests covered episode isolation, rewind during pause, failed preflight, script-only cast validation, external catalogue filtering and pack round trip.
- Chromium verified approval attention at 340 × 345, including a streamer request while Scenes retains focus, replacement at equal count, recovery without repeated animation, reduced motion and clearing after a decision.
- Chromium verified direct row seeking during playback and pause, Escape, retaining the current step on stop, editing on first focus and stopping audio on scene or workspace navigation. Inspected rehearsal status and controls at 390 and 1280 px.
- Chromium exercised scene-only submission to the real server while live playback held the worker, then restarted the process and verified paused restoration and cancellation. Simulated queue progress covered narrow and wide layouts, controls, navigation, draft editing and single-only autoplay. Go tests use synthetic WAV data and stubbed provider responses for paid requests.

In OBS leave chat selected, play, pause and wait. Verify a new external scene refusal pulses three times and shows a hint. Check reduced motion, discussion recovery, and idle cleanup.
