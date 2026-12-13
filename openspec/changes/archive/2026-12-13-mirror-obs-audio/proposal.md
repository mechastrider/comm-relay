## Why

Operators cannot hear some live cues without monitoring OBS separately.

## What Changes

Mirror all live OBS sounds by default under the existing app toggle. Include alert media, promotion voice and effects. Preserve explicit mute.

## Capabilities

### Modified Capabilities

- `admin-and-dock`: monitor every audible live overlay event.
- `screen-effects`: share launch timing with the application.

## Impact

Admin playback, settings text, OBS effect player and an additive WebSocket timing field. No operator decisions, portable data, storage or install changes.
