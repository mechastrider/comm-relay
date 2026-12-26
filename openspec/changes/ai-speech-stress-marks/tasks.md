## Implementation

- [x] 1.1 Add pronunciation guidance to the shared policy.
- [x] 1.2 Normalize accents on both sides of denylist checks and cover Russian homographs.
- [x] 1.3 Update operator guidance and canonical specs.

## Verification

- [x] 2.1 go test -race ./internal/aimessage ./internal/api and golangci-lint run ./...
- [x] 2.2 npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e -- --project=chromium web/e2e/ai-messages.spec.ts web/e2e/ai-history-detail.spec.ts web/e2e/ai-presentation.spec.ts web/e2e/external-dialogue.spec.ts web/e2e/character-scenes.spec.ts
- [ ] 2.3 During a Windows rehearsal with OBS and configured providers, compare plain and accented speech with the same voice.

## Stream follow-up

- [x] 3.1 Request plain speech and remove generated Russian stress marks except in explicit viewer pronunciations.
- [x] 3.2 Test the provider boundary and document the regression and decision.
