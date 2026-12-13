## Backend

- [x] 1.1 Add configuration, room identity, dialogue limits and bounded chat selection.
- [x] 1.2 Pass the same context to both calls and expose private job audit details.

## Frontend

- [x] 2.1 Add the controls and inspect context in admin and the OBS Messages dock.

## Docs

- [x] 3.1 Sync the AI messages spec and document the feature under Unreleased.

## Verification

- [x] 4.1 Run `go test ./...`, focused race tests and `golangci-lint run ./...`.
- [x] 4.2 Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and relevant Playwright checks.
