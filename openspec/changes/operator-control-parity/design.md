## Context

The dock exposes decisions absent from regular navigation.

## Goals

Support live operation with OBS closed and switching between surfaces.

## Decisions

Reuse the scene panel inside the guarded editor tabs so leaving rehearsal stops local playback. Use the existing visibility rules and wire snapshots to avoid a second policy implementation. Poll external status as the dock does because voice pause has no push event.

## Non-Goals

No changes to audio, storage, permissions or OBS layout.
