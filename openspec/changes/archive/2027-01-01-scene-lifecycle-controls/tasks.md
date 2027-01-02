## Implementation

- [x] 1.1 Add atomic transition preconditions and deferred completion.
- [x] 1.2 Keep approvals available while blocking new requests.
- [x] 1.3 Add dock confirmation and localized viewer outcomes.
- [x] 1.4 Update operator guidance and canonical specs.

## Verification

- [x] 2.1 go test -race ./internal/aimessage ./internal/api and golangci-lint run ./...
- [x] 2.2 npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e -- --project=chromium web/e2e/ai-messages.spec.ts web/e2e/ai-history-detail.spec.ts web/e2e/ai-presentation.spec.ts web/e2e/external-dialogue.spec.ts web/e2e/character-scenes.spec.ts
- [ ] 2.3 During a Windows rehearsal with OBS and configured providers, try two docks, stale revisions, review expiry and forced cancellation.
