## Context
Commands, awards and configuration have different save positions, history behavior and exit controls. Operators approved the Pult comparison after trying the prototypes.

## Goals / Non-Goals
Set a reusable pattern for catalog and configuration screens and keep direct routes usable. Other inspectors and live dock redesign are deferred.

## Component / Process / IPC Boundaries
Shell owns top-level history. Tabs and SplitPane own layout. Editors own data and validation. useDraftGuard mediates local and router transitions. Only the trusted admin frame reports pending state and language to the native host.

## State and Event Flow
Route selects a section. In-memory list state retains search, selection and scroll. Editing creates a draft. An explicit save runs the existing mutation. Only a successful result releases a pending transition. Refresh uses the browser unload flow.

## Threading / Async / Cancellation
Serialize native state updates. The Wails close hook reads an atomic snapshot. Reject overlapping submissions, retain input on failure and clean up observers and event listeners when unmounted.

## Security and Trust Boundaries
Validate frame origin and source. No form values travel to native close handling or browser preferences. Existing masked credential handling and server permissions remain in force.

## Decisions and Alternatives
Separate Awards reduces nesting. A full expanding primary tree remains an option. Searchable settings scale beyond horizontal platform tabs. Warn on exit instead of persisting secret-bearing drafts. See docs/research/ux-ui/variants.md for the decision record and interactive comparisons.

## Risks / Trade-offs
Small windows may hide destinations. Preserve the active tab and expose overflow. Forced process termination can lose unsaved work. Browser unload prompts depend on browser policy.

## Migration / Rollout / Rollback
Ship shell, draft guard and reference editors together. Preserve legacy hashes with replace redirects. Reverting the frontend and native bridge together leaves only optional UI preferences.

## Open Questions
Test temporary retention while following a link from an unsaved command to its reward before granting any exception to the guard.
