## 1. Transfer and reporting

- [x] 1.1 Return actionable validation fields in preview and apply, including specific keyword rule constraints.
- [x] 1.2 Render the rejection details in Settings and CLI reports and record the operator-visible change in the changelog.

## 2. Verification

- [x] 2.1 Verify the rejected host record remains unchanged while independent changes import. Run `go test ./internal/config ./internal/contentpack ./internal/packcli`, `go test ./...` and `golangci-lint run ./...`.
- [x] 2.2 Verify the Settings report and existing decision flow with `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run test:e2e -- web/e2e/content-packs.spec.ts`.
