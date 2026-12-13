## Context

NewStream.tsx posts a title. handleStartSession and viewer_ingest.go reach the same startSessionLocked transaction through named and automatic starts. Reopening the database can reuse an existing session.

## Goals

Keep one accurate reminder across operator surfaces and make extension safe during live chat.

## Non-Goals

No scheduling, platform detection, viewer notifications or independent background timer process.

## Component / Process / IPC Boundaries

Keep ownership in internal/store. internal/api validates requests and publishes invalidations. Share pure timing and formatting logic between React and static dock JS. Use existing localhost HTTP and /ws throughout.

## State and Event Flow

1. Load a snapshot when connected. Stage edits locally until confirmation. Include enabled and duration_minutes even when off.
2. Commit session and timer together. Keep recap hiding, publisher flush, AI cancellation and automatic day eligibility intact. Emit invalidation only after commit.
3. For live actions compare session and revision under the store lock. Start anchors at now. Set duration replaces the whole budget from the original timer start, clearing temporary extensions. Extend adds to the deadline even in overtime. Disable clears timing and preserves base minutes.
4. Render ceil((deadline_ms − now_ms) / 1000) with normalized zero, signed overtime and unbounded hour digits. Recompute on wake. Use local time for finish labels.

## Threading / Async / Cancellation

Serialize writes with session transitions. Reject arithmetic overflow before commit. Release the lock before network work. Coalesce invalidations with a trailing refresh, discard superseded reads and tear down listeners and ticks on unmount. After ambiguous failures read back before retry.

## Security and Trust Boundaries

Keep action validation server-side. Broadcast only event type. Log failures with operation and outcome, excluding titles and credentials. Use existing WS drop diagnostics.

## Decisions and Alternatives

Persist last session choices with its deadline in SQLite for atomic automatic rollover. Splitting them across config and database would leave partial updates possible. Absolute timestamps avoid drift from client suspension and eliminate tick broadcasts.

## Risks / Trade-offs

System clock corrections affect elapsed wall time. Refresh on focus and periodically while connected to recover dropped events. Disable writes while disconnected.

## Migration / Rollout / Rollback

Add isolated session metadata. Ship both clients with the server and retain a pre-upgrade database backup for recovery.

## Open Questions

None blocking. Editing the total replaces temporary extra time. Show the resulting finish before applying.
