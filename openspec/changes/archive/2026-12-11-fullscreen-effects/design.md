## Decisions

Use three built-in command action values and the existing duration field. The command ID, trigger, aliases, effect, duration and viewer cooldown travel in the existing commands pack section. The source URL belongs to OBS scene configuration; the animations ship with CommRelay.

The serial ingest loop owns a deadline per effect, shared across viewers and commands. An active repeat produces a rejected command outcome visible in the messages dock. Distinct actions retain independent deadlines. Viewers need no moderator approval.

An idle canvas is transparent and schedules no animation frames. Local previews run the same renderer with an explicit preview query that prevents a production socket connection. Studio lists Effects alongside its other sources. The center pane previews the animation and the inspector controls rehearsal playback. The catalog editor previews the unsaved command duration.

## Verification

Exercise interleaved viewer commands, export/import/export, editor save and Studio playback on desktop and narrow viewports. Check that the canvas clears after each effect and preview frames open no WebSocket.

The optional effect_density_pct integer travels in command packs and WebSocket effect frames. Migration 36 supports both development variants of schema 35 and leaves older commands without an explicit value. Rendering uses 100 percent by default. Importing an older record preserves a configured density. Studio keeps per-effect rehearsal values locally for the current visit.
