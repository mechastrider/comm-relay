## Context
Use docs/research/ux-ui as the decision record. Commands, Awards and Settings are sibling references.

## Goals / Non-Goals
Keep context visible while reviewing adjacent records and allow fast decisions during play. Preserve operator control over publication and paid requests.

## Component / Process / IPC Boundaries
React owns editors. The static dock retains its chat DOM, loads the existing embedded task and queue views and accepts only same-origin completion from the queue frame. Wails uses existing pending-state reporting.

## State and Event Flow
Selection, search and scroll belong to the session. Record changes use local drafts and current server revisions. The dock uses the existing review API and WebSocket states. Preserve errors and offer retry.

## Threading / Async / Cancellation
Disable duplicate actions, revalidate revisions and retain drafts on failure. Clean up requests and listeners on disposal.

## Security and Trust Boundaries
Never persist private messages or draft contents. Render user content as text and validate frame messages.

## Decisions and Alternatives
Character variant C with vertical sections and immediate editing, hybrid history and a resizable inspector, compact tabs in OBS. Keep alternatives in the prototype archive.

## Risks / Trade-offs
Test real scrollbar widths and small viewports. Loading a new tab must not discard a task draft or reset chat reading position.

## Migration / Rollout / Rollback
Deploy static assets together, preserve previous addresses and fall back on absent preferences. Revert web assets to roll back.

## Open Questions
The experimental command-to-reward draft exception remains deferred.
