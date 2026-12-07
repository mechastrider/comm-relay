## Context

The command pack has a YAML catalog. Character settings and portraits live in the saved profile and may refer to a command's presentation.

## Goals / Non-Goals

Restore saved characters and their shared AI configuration through the CLI. Keep provider credentials and message history in their existing stores.

## Decisions

- Add a versioned character manifest alongside the existing YAML catalog. Portrait filenames are derived from their contents. Legacy command references are materialized as image files with their presentation settings.
- Replace bindings for imported IDs and preserve the other characters. Validate trigger collisions before applying catalog changes.
- Apply shared settings automatically to a new profile and make replacing them explicit for initialized profiles.
- Read the export source with SQLite read-only access. Plan dry runs on a temporary database snapshot.

## Risks / Trade-offs

The target application should be closed during import so its in-memory settings match the database on next startup. The existing command importer applies commands individually. Retrying after a file or database error converges on the same pack.
