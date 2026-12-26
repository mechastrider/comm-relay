## Implementation

- [x] 1.1 Validate the four profile choices and merge Speech settings.
- [x] 1.2 Build the shared policy for generation and verification.
- [x] 1.3 Add an isolated paid phrase check without TTS.
- [x] 1.4 Surface private voice outcomes and stage in history and dock.
- [x] 1.5 Update operator guidance and canonical specs.

## Verification

- [x] 2.1 go test -race ./internal/aimessage ./internal/api and golangci-lint run ./...
- [x] 2.2 npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e -- --project=chromium web/e2e/ai-messages.spec.ts web/e2e/ai-history-detail.spec.ts web/e2e/ai-presentation.spec.ts web/e2e/external-dialogue.spec.ts web/e2e/character-scenes.spec.ts
- [ ] 2.3 During a Windows rehearsal with OBS and configured providers, compare military banter, masked profanity, real insults and uncertainty across both checks.
