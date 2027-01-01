# Persistence Schema
## State Inventory
Persist episode definitions, sound references and global presentation policy. Runtime and shared history are volatile.
## Changed Structures / Formats
V2 episodes by ID, ordered scenes and cues with stable IDs. Include recordings as ordinary sound media.
## Atomicity / Concurrency / Locking
Write recording before profile mutation. Reject stale generations. Snapshot playback.
## Encryption / Secret Storage / Privacy
No keys in packs. Private author notes are portable content.
## Migration / Downgrade / Backup / Export
Absent collection means empty. Existing pack conflict rules apply. Keep a profile backup for downgrade.
## Corruption Recovery / Cleanup / Uninstall
Regenerate unavailable sounds. Do not remove shared media on record deletion.
## Verification
Round trip to a fresh profile and check old imports.
