# Persistence Schema
Migration 41 rebuilds constrained revisions and restores all unlocks and indexes transactionally. Existing rules need no conversion. Reuse subject_ids JSON. Validate references under the store lock. V2 packs omit viewer state. Test fresh and upgraded SQLite files.
