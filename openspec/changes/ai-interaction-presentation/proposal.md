## Why
Viewer addresses and character answers currently merge into one paragraph. AI requests disappear when ordinary commands are hidden and failures are hard to see. The experiment switch obscures provider readiness.

## Users and Supported Platforms
Streamers, OBS operators and audiences; existing browser and Windows/macOS/Linux desktop support.

## What Changes
Separate authored banner blocks, one public lifecycle row per request, built-in !m with readiness, and persistent stop/resume without changing character commands.

## Capabilities
### Modified Capabilities
- `ai-messages`: built-in speech, readiness, stop and safe public status.
- `overlay-alerts`: attributed dialogue and speech banners.
- `obs-overlay`: AI rows independent of command hiding.
- `admin-and-dock`: built-in command discovery and recoverable stop.
- `config-store`: persistent pause and legacy flag compatibility.
- `chat-commands`: unconditional speech recognition except existing trigger conflicts.

## Scope / Non-Goals
No paid automatic probes, playback acknowledgements, provider replacements or publishing. Follow-up to experimental-ai-messages, character-replies and interactive-workspace.

## Impact
Additive wire data, persisted pause and compatible legacy config reads. No OS integration or package format changes.
