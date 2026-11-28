## Context
The approved concept separates browsing, testing and fine tuning. Existing AIFields renders all characters inline; provider tests do not return character replies. The command catalog supplies the visual reference.

## Goals / Non-Goals
Deliver gallery/detail/edit and real isolated preview. Preserve current config, providers, image ownership and live command behavior. No Stageshow dependency in production.

## Component / Process / IPC Boundaries
Dedicated React character workspace reuses shared Button, Field and Dialog controls and semantic CSS tokens. A separate preview component owns HTTP cancellation/audio blob lifetime. The AI service owns preparation, verification and synthesis; HTTP only decodes/maps results.

## State and Event Flow
Selection uses stable character IDs; a local draft edits the existing array with section-scoped config updates. Save closes edit only after success; errors retain draft and open affected sections. Dirty internal navigation uses confirmation; router and unload guards remain active. Previews use only saved settings, clear on edit/selection and are never sent to production dispatch.

## Threading / Async / Cancellation
Use the service mutex only to reserve/release its existing active slot. Provider calls run outside it with request cancellation and an overall timeout. Config revision is checked before returning; update cancellation remains effective. No automatic paid retries.

## Security and Trust Boundaries
Strict bounded JSON, saved server-side credentials, existing provider validators and independent verification. Return audio directly to requester memory, no public asset or audit entry. Log outcome and stage without message text, generated reply or credentials.

## Decisions and Alternatives
Use native details/summary for disclosure and React shared controls, not the illustrative kit. Separate production preview rather than reusing live chat injection, because local tests must not play in OBS. Return bounded base64 audio rather than persisted files to avoid cleanup and accidental live playback.

## Risks / Trade-offs
Provider calls cost money; confirmation is explicit. Single active slot may return busy during stream processing. Preview is preparatory work, not a new live operator decision. Browser QA cannot establish native OBS/Wails audio behavior.

## Migration / Rollout / Rollback
No data migration; retain IDs, unknown image style properties and section merge behavior. Rollback UI/API together.

## Open Questions
None blocking the approved scope. Real provider quality depends on operator configuration.
