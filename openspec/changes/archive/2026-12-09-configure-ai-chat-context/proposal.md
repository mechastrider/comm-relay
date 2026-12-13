## Why

Character replies need to follow conversations with different message lengths and stream delays. A viewer can also refer to another chatter's line.

## Users and Supported Platforms

Browser and desktop operators configure the feature. They inspect selected context in admin and the OBS Messages dock. Twitch adds exact reply lookup. Recent context works across supported streaming platforms.

## What Changes

- Expose the maximum dialogue pairs and history byte budget.
- Add independent opt-ins for a Twitch quote and recent chat, with a configurable lookback.
- Show selected context in private AI job details.

## Capabilities

### Modified Capabilities

- `ai-messages` gains configurable context selection and operator inspection.

## Scope / Non-Goals

Outbound communication continues through the existing overlays. Provider calls and moderation stages retain their existing flow.

## Impact

The options are local AI profile settings. Content packs retain their existing format and transfer scope. Selected chat context follows the existing local AI job audit retention.
