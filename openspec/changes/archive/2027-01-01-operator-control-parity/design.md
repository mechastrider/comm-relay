## Context

The dock exposes decisions absent from regular navigation.

## Goals

Support live operation with OBS closed and switching between surfaces.

## Decisions

Share polling, revision checks, pending transitions and transport actions between two scene views. The dock keeps compact controls. The app uses the editor split pane and tree with a dedicated live script and standard admin control sizes. Changing tabs stops local playback through the existing draft guard. Use the existing visibility rules and wire snapshots to avoid a second policy implementation. Poll external status as the dock does because voice pause has no push event.

## Non-Goals

No changes to audio, storage, permissions or OBS layout.
