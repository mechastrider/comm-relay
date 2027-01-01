## Implementation

- [x] 1.1 Record original phrase ranges and preserve the selected rule snapshot.
- [x] 1.2 Render operator highlights in both chat surfaces.
- [x] 1.3 Link the history entry to the message and the matching rule.
- [x] 1.4 Update operator guidance and canonical specs.

## Verification

- [x] 2.1 go test -race ./internal/aimessage ./internal/api and golangci-lint run ./...
- [x] 2.2 npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e -- --project=chromium web/e2e/ai-messages.spec.ts web/e2e/ai-history-detail.spec.ts web/e2e/ai-presentation.spec.ts web/e2e/external-dialogue.spec.ts web/e2e/character-scenes.spec.ts
- [ ] 2.3 During a Windows rehearsal with OBS and configured providers, check typos, Cyrillic, emoji, repeated words and legacy records.
