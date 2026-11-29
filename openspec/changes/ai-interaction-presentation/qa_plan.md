# QA Plan
## Platform Matrix
Automated Windows host checks; browser desktop/narrow and dark/light. Native Windows OBS verification recorded separately. macOS/Linux native smoke unavailable on this host.
## Behavior and UI Scenarios
P0: no unsafe text, correct authorship on reload, stop persistence, canceled late results, no duplicate paid work. P1: !m readiness/conflicts, every public state, hidden commands on/off, status-before-message, bounded rows, long banners, keyboard and visible recovery in dock.
## Filesystem / IPC / Permission / Lifecycle Scenarios
Config write failure and restart cancellation; no new native permissions/IPC.
## Persistence Migration / Corruption / Recovery
Legacy true/false flags, incomplete providers, missing keys, catalog collision, approved text after TTS failure.
## Install / Upgrade / Downgrade / Packaged-App Smoke
Build assets then Go; do not claim OBS or paid smoke without evidence.
## Automated Commands / Manual Setup / Fixtures
`npm ci`; `npm run typecheck`; `npm run lint`; `npm test`; `npm run build`; `npm run test:e2e`; `go test ./...`; `go test -race ./internal/aimessage/... ./internal/api/...`; `golangci-lint run ./...`. Use synthetic providers and isolated test data.
## Evidence and Explicit Skips
Record actual results in implementation-evidence.md. Paid smoke only with explicit authorization.
