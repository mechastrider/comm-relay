## Context
Immutable revisions already support fixed lists of characters. Unlock history is viewer scoped.

## Goals / Non-Goals
Support arbitrary nesting without extra counters, XP or new live decisions.

## Decisions
Use sorted subject_ids to avoid revisions on reorder. Count lifetime ownership by ID so edits never invalidate earned requirements. Keep collection issuance per revision like other one-time rules. Evaluate dependencies first inside the fact transaction. Live propagation starts only on newly acquired IDs to avoid announcing pending backfills. Stage achievement imports together so validation sees the final graph.

## Risks and rollback
Validate disabled edges too. Restore a pre-upgrade backup before downgrading.
