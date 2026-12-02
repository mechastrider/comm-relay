# QA Plan
## Platform Matrix
Windows browser Chromium, desktop 1100×760 and narrow 390×760, existing semantic dark theme, mouse and keyboard. Compare the command catalog shared controls. Native Wails and OBS require separate host smoke where available.
## Behavior and UI Scenarios
Gallery → detail → edit → save; empty/search miss; create/delete with bindings; image upload and primary image; dirty back/cancel/router navigation; delayed save lock; validation inside disclosures; localized long content. Preview confirm/cancel, allowed/rejected/review/error, local audio play, unmount cancellation and no production dispatch. OBS existing review context/actions continue unchanged.
## Filesystem / IPC / Permission / Lifecycle Scenarios
No new file/OS permission; assert preview writes no audio. Request cancellation and config revision changes reject stale preview results.
## Persistence Migration / Corruption / Recovery
No migration. Failed save preserves draft; section save preserves other settings.
## Install / Upgrade / Downgrade / Packaged-App Smoke
No installer changes; rebuild frontend before Go. State native smoke availability explicitly.
## Automated Commands / Manual Setup / Fixtures
`npm ci --cache var/npm-cache`; `npm run typecheck`; `npm run lint`; `npm test`; `npm run build`; `npm run test:e2e -- --project=chromium web/e2e/ai-messages.spec.ts`; `go test -race ./internal/aimessage ./internal/api`; `golangci-lint run ./...`. Use fake providers and isolated E2E config, never paid credentials.
## Evidence and Explicit Skips
Record execution outcomes here after implementation. Native host and paid-provider checks are not implied by mocked browser tests.

## Execution evidence
- PASS: npm ci (workspace cache), typecheck, ESLint, frontend build and embedded server build.
- PASS: npm test with TZ=UTC: 212 surface tests and 45 unit tests. The first run exposed an existing reward-history timestamp assertion tied to UTC.
- PASS: 12 focused Chromium E2E cases: create/upload/save, gallery search, keyboard selection/focus return, dirty confirmation, paid-preview confirmation, moderation without audio, explicit local WAV playback without autoplay, edit cleanup, failed save retaining draft/open disclosures/focused error, retry, desktop/narrow layout and existing OBS dock approval flows.
- PASS: focused new Go preview/HTTP tests, including moderation, wrong target, busy/preflight, cancellation, changed configuration, provider failure, no jobs/frames/audio files/cooldowns, strict JSON and no-store. go vet passes for aimessage and api.
- PASS: OpenSpec change and all 30 canonical specs validate. Removed a pre-existing duplicate Interactive workspace requirement while retaining both legacy navigation aliases.
- Visual review: compared Characters details/editor with the Commands catalog at 1100×760 and 390×760. Shared input backgrounds, borders, labels and physical buttons match; narrow pages scroll and save controls remain reachable. Screenshots are local Playwright output, not committed product assets. Only the existing dark admin theme is supported.
- Full go test ./... was attempted with default and workspace temp roots. Assertions passed but Windows TempDir cleanup intermittently failed with “directory is not empty” across existing API/config/command/store tests. A serial targeted package run passed api; aimessage had the same cleanup-only failure in an existing moderation corpus case. New focused tests pass.
- Unavailable: race detector (CGO disabled and no C compiler found); golangci-lint (installed binary built with Go 1.26 cannot analyze target Go 1.27.1). These gates remain open, not waived.
- Not exercised: native Wails/OBS host audio and real paid providers. Browser OBS-dock regressions pass; fake provider tests establish local-preview isolation. No deployment or publishing occurred.
