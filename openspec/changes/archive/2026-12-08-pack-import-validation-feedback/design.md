## Context

The transfer reports a record comparison and currently reduces configuration validation to its generic error string. Rule validation also combines separate constraints into one form-level message.

## Goals

- Surface the concrete validation field and corrective message inside the existing Settings import dialog and CLI report.
- Retain the current comparison and decision flow for unresolved versions.

## Decisions

- Add optional validation fields to the shared result row. The transfer still skips a rejected record and preserves its baseline.
- Reuse the keyword rule checks to obtain a specific path and message during transfer. Preserve the existing form-level field key for the host settings editor.
- Format validation fields in the current report row. Use existing Settings content pack comparison and shared dialog controls as the visual reference.

## Non-Goals

Per-field merging, changes to activation or validation limits, and pack schema changes are outside this repair.
