## Context

Dialogue memory is currently limited to three exchanges and a 3,000-byte estimate. The local chat buffer maintains the messages operators can inspect and remove.

## Goals / Non-Goals

Configure dialogue count and size. Provide exact Twitch quotes and short excerpts for addressed replies. Platform-side publishing is outside the feature scope.

## Component / Process Boundaries

Connectors identify the chat room and Twitch's direct parent message. The API chat buffer supplies context from earlier visible entries, and the AI service records the result with existing dialogue details. Preparation and verification share the snapshot.

## State and Event Flow

Record a live message in history before ingest can admit an addressed reply. At preparation select from entries preceding the trigger, filtered by room, stream start, current visibility and ordinary chat eligibility. Prefer a retained exact parent. Otherwise choose the newest eligible whole messages within the lookback and budget, then restore chronological order.

## Threading / Async / Cancellation

Reuse the history lock to copy the relevant retained messages. Resolve store queries outside the history lock. The existing job deadline and configuration revision still govern provider work.

## Security and Trust Boundaries

Both external sharing options default off. Treat quoted names and text as untrusted dialogue. Keep the selection in the existing operator audit and omit it from ordinary logs and public frames.

## Decisions and Alternatives

The byte unit matches existing history accounting and keeps the bound independent of the model. Start with a 3,000-byte chat-context budget, a 1–3,600-second window, at most 20 recent messages, and dialogue bounds of 0–20 pairs and 1–24,000 bytes. Resolve the Twitch parent from retained history to respect local deletion and visibility.

## Migration / Rollout / Rollback

Older configs keep prior dialogue limits and gain disabled chat-context options. The existing content pack excludes these profile settings and runtime viewer data.
