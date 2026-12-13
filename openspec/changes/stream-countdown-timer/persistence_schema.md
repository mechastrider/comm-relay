# Persistence Schema

## State Inventory

| Store | Data/owner | Location/portability | Format/schema | Sensitivity |
|---|---|---|---|---|
| SQLite | Current session reminder | comm-relay.db beside config, profile only | stream_timer singleton | Private timing |

## Changed Structures / Formats

Use a singleton keyed by a constant with session_id referencing stream_sessions.id ON DELETE CASCADE, positive revision, enabled boolean, positive duration_minutes divisible by five and nullable UTC started_at and deadline_at. Require both timestamps exactly when enabled. Derive added time from deadline minus start and base. An absent row means off, 120 minutes, revision zero for the current session.

## Atomicity / Concurrency / Locking

Read remembered fields before replacing the singleton in the session transaction. Never copy old timestamps. Compare session ID and revision on live writes under the store mutex. Update in-memory state and notify only after commit.

## Encryption / Secret Storage / Privacy

Use existing profile access controls. No secrets, new encryption keys or timer history.

## Migration / Downgrade / Backup / Export

Next available Goose migration creates the empty table. No retrofit to active streams. Include with full profile backup only. Exclude from Git packs. Down migration drops timer data only. Restore a compatible backup when reverting binaries.

## Corruption Recovery / Cleanup / Uninstall

Reject mismatched session timing and surface a recoverable error. Preserve the DB for diagnosis. Simulator reset clears dependent data. Follow existing profile retention on uninstall.

## Verification

Test upgrade, repeat open, failed transition rollback, concurrent starts, stale extensions, simulator reset and backup restore.
