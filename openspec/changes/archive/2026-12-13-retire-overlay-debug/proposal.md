## Why

The retired Studio test panel left duplicate overlay routes, a socket audience and draft checks with no visible receiver. Simulation now exercises the real scene in a separate profile.

## What Changes

- **BREAKING** Remove dedicated test pages, socket and scenario actions and the obsolete greeting and progression preview endpoints.
- Render progression drafts locally. Keep live URLs, Studio samples and simulation unchanged.
- Remove unreachable UI and Go helpers. Preserve greeting records, character assets and content pack compatibility.

## Capabilities

### Modified Capabilities

- `overlay-debugging`, `http-api`, `websocket-feed`: retire the isolated channel.
- `obs-overlay`, `obs-leaderboard`, `leaderboard-visibility`, `overlay-alerts`: remove debug branches.
- `admin-and-dock`, `viewer-visual-status`: preview unsaved progression locally.

## Impact

Old test URLs stop working. Use -simulate with ordinary sources. No database or portable content changes and no new live operator decisions.
