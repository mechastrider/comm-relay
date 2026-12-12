## Platform Matrix
Windows Chromium, Russian and English, desktop and narrow views. Wails-tagged Go tests and desktop bridge tests cover the native boundary.

## Behavior and UI Scenarios
Exercise the old bookmarks, workspace re-entry, Back and Forward, overflow, resizing, search, draft decisions, invalid input, a failed request and retry. Compare command and award editors and settings leaves.

## Filesystem / IPC / Permission / Lifecycle Scenarios
Verify frame validation and the pending/clean close decisions including refusal and native errors. For desktop smoke edit a field, close, decline, then save and close cleanly.

## Persistence Migration / Corruption / Recovery
Check width restoration independently from draft content. A failed operation must not navigate. No migration needed.

## Install / Upgrade / Downgrade / Packaged-App Smoke
No installer change. Check the packaged window and native close question before release.

## Automated Commands / Manual Setup / Fixtures
Use npm ci, typecheck, lint, test, build and test:e2e with isolated local fixtures. Run go test ./..., go test -tags wails ./cmd/comm-relay-desktop and golangci-lint run ./.... Validate both deltas and inspect the prototype links.

## Evidence and Explicit Skips
See web/e2e/pult.spec.ts, web/admin/src/services/desktop-shell.test.ts and cmd/comm-relay-desktop/draft_wails_test.go. A real OBS session and packaged desktop close smoke remain outside browser automation.

### Windows verification, 2026-12-12
The Chromium suite passed 155 tests. The last narrow-editor selection correction was verified with 10 focused checks. Windows screenshot references generated locally during the run establish repeatability only. The repository has Linux references, which were not regenerated on Windows. The frontend build, type check, ESLint, UTC unit suite, desktop bridge tests, Wails-tagged tests, production build and changed-line Go lint passed.

A production Wails process used an isolated profile and a temporary copy of the compiled admin with a local UI driver. Editing the server port caused the native close prompt to appear. Declining retained the draft. The driver saved it, verified the updated port through the local API and closed normally. No release installer or live OBS session was exercised.

The repository-wide Go gate remains non-green. The external mw5-jake pack has schema version 2 while its existing test expects 1. Windows intermittently fails temporary directory cleanup in unrelated test packages. The full linter reports existing unchecked returns in connectors and an unformatted local helper. The Wails-tagged linter also reports existing unchecked startup message dialogs outside this diff.
