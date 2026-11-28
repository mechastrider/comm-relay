## Why

The Characters tab exposes every character as an expanded form. Operators need to browse portraits, inspect one character, try a local reply and deliberately enter fine tuning. The user approved this progression in a Stageshow concept and requested implementation.

## Users and Supported Platforms

Stream operators using the browser admin or Windows desktop webview, including narrow windows.

## What Changes

- Gallery with search, portraits, command bindings and missing-setup hints.
- Character detail with local paid reply preview and collapsible summaries.
- Separate editor with basic fields open and behavior, images and technical identifiers progressively disclosed; preserve validation, uploads and unsaved-change protection.
- An isolated bounded preview API returning verified text, selected artwork and audio without broadcasting, adding production jobs or consuming viewer cooldowns.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `admin-and-dock`: character gallery, detail, editing and local testing.
- `ai-messages`: isolated character preview.
- `http-api`: preview action contract.

## Scope / Non-Goals

Preserve config fields, voice providers and command semantics. No voice marketplace, new character pack, database migration or new live operator decision. Existing OBS dock review/approve/cancel workflow stays unchanged; local previews must not appear there or play on stream.

## Impact

React admin, local HTTP handler and AI service. Requests use saved configuration and explicit paid confirmation. Audio remains in the requesting browser memory and is never published as an overlay asset. Existing deployment and data formats remain compatible.
