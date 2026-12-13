## Behavior and UI Scenarios

Verify older profiles, configured limits, quote priority, visibility and age filters, and identical selection for prepare and verify. Check the existing Speech settings on desktop and at 390 px, including save, keyboard focus and the OBS Messages job disclosure. Use local fixtures for provider traffic.

## Automated Commands / Manual Setup / Fixtures

Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, relevant `npm run test:e2e`, `go test ./...`, focused race tests and `golangci-lint run ./...`.

## Evidence and Explicit Skips

Go tests and lint passed. Focused race checks covered Twitch mapping, reply parsing, chat selection, dialogue and both provider requests. Frontend typecheck, lint, unit tests and build passed. The 21 AI Messages Chromium scenarios covered settings persistence, shared field styling at 1,100 and 390 CSS pixels, and context display in the OBS Messages dock page. Native OBS and live Twitch traffic were unavailable.
