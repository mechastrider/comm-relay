# Implementation Slices
## Slice: Character gallery and safe local rehearsal
Outcome: inspect, edit and rehearse one saved character without triggering the stream.
Skills: comm-relay-admin-ui, ux-form-practices, api-conventions, comm-relay-backend-golang, golang-tests, changelog.
Scope: AI admin components, preview service/HTTP, tests and specs. No publishing.
### Backend
- [x] 1.1 Implement bounded isolated preview and strict HTTP action with no production dispatch.
- [x] 1.2 Verify moderation, busy, cancellation, stale config and provider failure using fake providers.
### Frontend
- [x] 2.1 Implement searchable gallery and read-only details with existing assets and command context.
- [x] 2.2 Implement progressive editing, dirty navigation, scoped save, validation and image operations.
- [x] 2.3 Implement confirmed local preview, cancellation, audio lifecycle and error recovery.
### Docs
- [x] 3.1 Update Unreleased and synchronize implemented canonical requirements.
## Gate: qa
- [ ] Q.1 Run npm ci/typecheck/lint/test/build and focused test:e2e; go test -race ./internal/aimessage ./internal/api; golangci-lint run ./...; record responsive visual and host coverage.
## Gate: review
- [x] R.1 Review diff for scope, errors, concurrency and compatibility; resolve critical findings.
## Gate: distribution-readiness
- [x] D.1 Verify frontend build and Go embedding without publishing.

QA gate remains open for the toolchain/Windows cleanup and native-host limitations recorded in qa_plan.md.
