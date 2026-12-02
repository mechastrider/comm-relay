# Implementation Slices
## Slice: Built-in speech and persistent stop
> Outcome: !m readiness and stop work across operator surfaces without destructive command changes.
> Skills: comm-relay, api-conventions, comm-relay-backend-golang, comm-relay-admin-ui, golang-tests
- [x] 1.1 Backend: compatible config/readiness, conflicts and persistent stop/resume.
- [x] 1.2 Frontend: built-in command and shared admin/dock controls.
## Slice: Attributed public interaction
> Outcome: banners and bounded public rows preserve authorship and safe lifecycle states.
> Skills: obs-overlay-themes, web-static-frontend, comm-relay-observability
- [x] 2.1 Backend: safe persisted projection and structured alert fields.
- [x] 2.2 Frontend: dialogue/speech banners and race-safe public rows.
- [x] 2.3 Frontend: operator failure highlighting and recovery.
## Gate: qa
- [ ] Q.1 Add meaningful backend/frontend regression cases and run automated checks.
- [x] Q.2 Verify browser appearance and record native/paid evidence gaps.
## Gate: review
- [x] R.1 Review diff, sync specs, update Russian changelog and setup documentation.
## Gate: distribution-readiness
- [ ] D.1 Verify build and upgrade compatibility without publishing.
