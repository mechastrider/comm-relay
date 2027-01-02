## Context
Both control surfaces share a local endpoint. Timer-driven scene changes bypass operator action logging.

## Goals
Correlate a client attempt with admission and explain local skips using transition history.

## Decisions
- Resolve duplicates before temporary blocks to preserve lost-response recovery.
- Capture phase inside the admission lock to avoid later scene changes. Log HTTP outcomes at the boundary to include access failures.
- Use the existing control endpoint as the verified source because both surfaces send the same payload.

## Non-Goals
No client edits, persistent pause, automatic retries or new metrics.
