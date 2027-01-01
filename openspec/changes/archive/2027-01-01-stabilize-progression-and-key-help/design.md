## Context
Delayed focus can override subsequent input. The key hint is positioned relative to a heading inside a scrolling form.

## Goals / Non-Goals
Keep keyboard navigation reliable and preserve drafts on errors. No global tooltip redesign or test retries.

## Decisions
Apply initial editor focus in the React layout phase. Measure available space at the credential heading and prefer above when it fits. Check threshold ownership under the existing store lock, excluding the current row on update. Retain the database uniqueness constraint and localize the error by code.

## Risks / Trade-offs
An extra indexed lookup is acceptable for operator edits. If neither side fits, prefer the larger space and retain the expandable inline help.
