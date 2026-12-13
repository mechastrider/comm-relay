## Why

Streamers lose track of time while reading chat. A quiet reminder in the OBS messages dock should make it easy to wind down or extend a show without leaving OBS.

## Users and Supported Platforms

Operators using the desktop shell, browser admin or OBS messages dock on existing supported systems.

## What Changes

- Offer a duration in New stream. Remember enablement and duration across manual and automatic starts. Default to off and two hours.
- Show a synchronized countdown in the app header and pinned dock header. Increase emphasis at 30, 15 and 5 minutes and count into overtime.
- Allow live start, duration edits, one-off extensions and disablement from either surface, independent of session resets.

## Capabilities

### New Capabilities

- `stream-countdown-timer` defines session timing, preference and recovery rules.

### Modified Capabilities

- `admin-and-dock` covers setup, visibility and live controls.
- `http-api` extends session start and adds timer reads and actions.
- `websocket-feed` signals changes for synchronized displays.

## Scope / Non-Goals

One private visual reminder. Exclude target clock input, pause, audio, chat commands, viewer graphics, OBS automation and automatic stream termination.

## Impact

Keep session timing and remembered choices local to the profile. Git content backups and import/export stay unchanged. Preserve existing start clients and session side effects. Ship embedded assets with the binary. No external service, additional permissions or installer changes.
