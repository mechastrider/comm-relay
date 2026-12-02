## ADDED Requirements

### Requirement: Local character preview action
`POST /api/ai-messages/preview` SHALL accept only `character_id` and `text` in a bounded JSON object. It SHALL use saved settings and return `prepared`, `presentation`, optional base64 `audio`, `audio_mime`, and `duration_seconds`. It MUST use the standard error envelope for invalid input, unavailable service, conflict and provider failure, and disable response caching.

#### Scenario: Preview response
- **WHEN** an operator submits a valid request
- **THEN** the endpoint returns the isolated preview result without generating a WebSocket alert
- **WHEN** the body contains unknown fields or trailing JSON
- **THEN** it is rejected before calling a provider
