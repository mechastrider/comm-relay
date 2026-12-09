## 1. Transfer and Settings

- [x] 1.1 Add bulk replacement to the shared import and CLI. Verify the plan token, selected scope, local-only records, and rejected records through content pack tests.
- [x] 1.2 Add the temporary mode and review in the existing Settings dialog. Verify the apply path and default through the browser scenario and update the changelog.
- [x] 1.3 Raise keyword limits and show standalone validation details. Run the pack validation command on the operator's MW5 pack and document it in the pack repository.

## 2. Verification

- [x] 2.1 Run `go test ./...`, `golangci-lint run ./...`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run test:e2e -- web/e2e/content-packs.spec.ts`.
