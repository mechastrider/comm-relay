# Implementation Slices

## Slice: Start a stream with a remembered budget

> **Outcome** Manual and automatic starts restore the chosen duration and switch.
> **Acceptance** Run `go test ./internal/store ./internal/api` and confirm New stream from Live and Audience.
> **Skills** database-migrations, api-conventions, comm-relay-admin-ui, golang-tests
> **Scope** Session transaction, start handlers, NewStream and locales.
> **Allowed fallout** Fixtures, migration, tests and translations.
> **Blocked** Changes to session eligibility or content transfer.

- [ ] 1.1 Backend — migrate singleton state and test upgrade, reopen, simulator reset and rollback.
- [ ] 1.2 Backend — validate optional timer input, implement snapshot reads and seed both session paths with legacy request tests.
- [ ] 1.3 Frontend — implement remembered setup, hold and manual five-minute controls, finish preview, cancellation and dialog tests.

## Slice: Manage time during the show

> **Outcome** Operators see and adjust one countdown in admin and OBS without resetting the session.
> **Acceptance** Run `npm test` and reproduce the overtime extension in both surfaces.
> **Skills** comm-relay-admin-ui, web-static-frontend, api-conventions, comm-relay-observability
> **Scope** Store, HTTP, WS, shared timing, app header and dock.
> **Allowed fallout** Diagnostics, cache versions, localized strings, tests and docs.
> **Blocked** Viewer output, OBS control, signing and publication.

- [ ] 2.1 Backend — implement guarded live actions and test simultaneous edits, invalid requests and overtime.
- [ ] 2.2 Backend — publish post-commit invalidations including auto-start and verify logs and pipeline drop counters.
- [ ] 2.3 Frontend — share balance calculation, threshold tests, snapshot refresh and stale-state recovery.
- [ ] 2.4 Frontend — add global header controls and verify accessible actions and errors against existing toolbar controls.
- [ ] 2.5 Frontend — add pinned dock controls and test narrow layouts, tab switches and leaderboard independence.
- [ ] 2.6 Frontend — add Playwright coverage for two surfaces, reconnects and conflict recovery.
- [ ] 2.7 Docs — document usage, add Russian Unreleased notes and sync implemented OpenSpec deltas at closeout.

## Gate: qa

- [ ] Q.1 Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run test:e2e`.
- [ ] Q.2 Run `go test -race ./...`, `golangci-lint run ./...` and `git diff --check`.
- [ ] Q.3 Execute qa_plan.md in OBS and desktop, recording results and gaps per platform.

## Gate: review

- [ ] R.1 Review the fresh diff for atomic transitions, stale clients, privacy and keyboard access. Resolve critical findings and rerun affected checks.

## Gate: distribution-readiness

- [ ] D.1 Verify embedded assets, upgrade and rollback against distribution_plan.md without signing or publishing.
