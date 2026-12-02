# Persistence Schema
## State Inventory
config.json owns ai_messages.paused. Existing SQLite AI audit JSON owns approved public text and character label; no table migration required.
## Changed Structures / Formats
Pause defaults false. Legacy experimental_ai_messages is accepted and ignored, then omitted when saving. Optional job projection defaults empty for old non-dispatched records; successful legacy records derive safe source text.
## Atomicity / Concurrency / Locking
Existing config lock and service mutex; persist stop before confirming. Failure preserves a recoverable error.
## Encryption / Secret Storage / Privacy
No new secrets. Never publish provider diagnostics or unapproved text in public statuses.
## Migration / Downgrade / Backup / Export
No destructive catalog edits. Existing m conflicts keep routing. Downgrade requires config backup because older binaries do not recognize pause.
## Corruption Recovery / Cleanup / Uninstall
Existing audit retention, config errors and media cleanup remain.
## Verification
Round-trip pause, legacy flags, conflicts, interrupted work and source attribution.
