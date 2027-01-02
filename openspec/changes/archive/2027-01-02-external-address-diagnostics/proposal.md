## Why
A missing voice request cannot be traced across the local client and server when pause reasons collapse and admission decisions leave no session record.

## What Changes
Expose independent voice pauses in v1 and log transitions and request outcomes at Info.

## Capabilities
### Modified Capabilities
- external-character-dialogue

## Impact
Local clients must tolerate external_paused. No schema, content pack, UI or playback changes.
