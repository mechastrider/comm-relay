## Implementation

- [x] 1.1 Run two generators under one provider backoff policy.
- [x] 1.2 Select ready jobs by source class and age, preserving progression once per dispatch.
- [x] 1.3 Track client feedback in the WebSocket reader and release missing players.
- [x] 1.4 Share the scheduler between the OBS alert and application audio clients.
- [x] 1.5 Expose timing preferences and a compact operator waiting indicator.
- [x] 1.6 Update operator guidance and canonical specs.

## Verification

- [x] 2.1 go test -race ./internal/aimessage ./internal/api and golangci-lint run ./...
- [x] 2.2 npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e -- --project=chromium web/e2e/ai-messages.spec.ts web/e2e/ai-history-detail.spec.ts web/e2e/ai-presentation.spec.ts web/e2e/external-dialogue.spec.ts web/e2e/character-scenes.spec.ts
- [ ] 2.3 During a Windows rehearsal with OBS and configured providers, check simultaneous generation, expiry, disconnect, muted monitoring and both playback paths.
