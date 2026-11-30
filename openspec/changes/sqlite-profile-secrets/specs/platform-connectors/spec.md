## MODIFIED Requirements

### Requirement: YouTube supports simple page mode and API OAuth mode
YouTube SHALL default to connection mode `page` (channel handle / video URL, no Google Cloud). Mode `api` SHALL use stored OAuth tokens. `POST /api/youtube/oauth/start` SHALL open the system browser for Google consent and keep the access token in memory and persist the refresh token in the selected credential store. Tokens MUST never be logged. Redirect URI SHALL be `http://127.0.0.1:<server_port>/oauth/youtube/callback`.

#### Scenario: Simple mode
- **WHEN** YouTube is enabled with connection mode `page` and a channel handle
- **THEN** the connector reads public live chat without requiring a refresh token

#### Scenario: OAuth start
- **WHEN** the operator starts YouTube API connect with client credentials present
- **THEN** the system browser opens the Google authorization URL and the API returns `opened` plus `authorization_url`
