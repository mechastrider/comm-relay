## Context
Chat names also select speech voices. Keep old speaker keys separate from new address settings.
## Goals / Non-Goals
Use exact names with optional punctuation. A sentence starting with a name can trigger a paid reply, so use explicit opt-in.
## Component / Process / IPC Boundaries
Use shared Go classification for history, WebSocket, retry and ingest. Keep the existing config API.
## State and Event Flow
Count natural activity before admitting a reply. Skip other reactions even on refusal. Preserve Twitch reply handling.
## Threading / Async / Cancellation
Reuse snapshots, admission queue, stop and moderation. Count only on ingest.
## Security and Trust Boundaries
Validate unique names locally. Never include chat text in counters.
## Migration / Rollout / Rollback
Absent settings disable natural replies. Disable names to roll back. Keep old commands until usage supports a separate removal decision.
