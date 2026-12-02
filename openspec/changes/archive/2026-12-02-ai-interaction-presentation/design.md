## Context
Implementation follows the approved conversation plan. Existing job records and statuses provide the lifecycle, but display projection conflates response and source.

## Goals / Non-Goals
Readable attribution and reliable public status. No unmoderated public text or playback confirmation claim.

## Component / Process / IPC Boundaries
Go service owns readiness and safe public projection. Static chat owns bounded row updates. Alert renderer owns attributed blocks. React and dock reuse service controls.

## State and Event Flow
Publish placeholders immediately. Only explicitly approved public text may appear after moderation; retain it on TTS failure. Persist the approved projection with the job for reload. Status events include source identity, revision, kind and character; history uses the same projection. A final update may reinsert an expired row once, but visible updates preserve TTL.

## Threading / Async / Cancellation
Service mutex serializes stop/admission; persisted pause is checked before paid work. Stop cancels outstanding work and broadcasts playback cancellation. Resume does not resurrect canceled jobs.

## Security and Trust Boundaries
Public status excludes moderation/provider details and unsafe text. Operator history remains private to the local operator UI. No automatic paid checks.

## Decisions and Alternatives
Both banner blocks stay visible. Pending public rows contain only author and status. Built-in !m is always recognized except existing catalog conflicts, which preserve the legacy route until renamed. Incomplete setup is valid storage but not runtime readiness.

## Risks / Trade-offs
Status races and reload must not misattribute the answer or duplicate final rows. Old flags are ignored, so configured speech becomes available after upgrade.

## Migration / Rollout / Rollback
Read legacy experimental flag but omit it on write. New pause defaults false. Existing conflicts are preserved. Back up config before downgrade; older binaries do not understand pause.

## Open Questions
None. Native OBS and paid smoke require external evidence.
