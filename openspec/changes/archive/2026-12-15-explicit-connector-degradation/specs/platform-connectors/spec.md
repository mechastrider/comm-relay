## MODIFIED Requirements

### Requirement: VK Live is read-only without OAuth
When VK is enabled with a channel slug, the connector SHALL attach to the public VK Live WebSocket API and publish unified `vk` messages. No VK OAuth SHALL be required. Because VK does not publish a chat API for third-party applications, the connector SHALL report an operator-facing reason when its public endpoints stop working.

#### Scenario: Channel slug set
- **WHEN** VK is enabled with slug `example`
- **THEN** the connector connects and publishes `platform` `vk` messages

#### Scenario: WebSocket token missing
- **WHEN** the VK page no longer exposes a WebSocket token
- **THEN** VK status is `reconnecting` with a detail saying the token is unavailable and the public chat API may have changed

#### Scenario: WebSocket connection rejected
- **WHEN** the VK pubsub server returns an error envelope
- **THEN** VK status is `reconnecting` with a detail saying the connection was rejected and the public chat API may have changed
- **AND** logs and diagnostics include only the rejection code and a local explanation, never the upstream error message

#### Scenario: Unrecognized chat events
- **WHEN** the VK socket delivers ten unknown event types or malformed chat payloads without a valid chat message between them
- **THEN** the status detail warns that VK is sending unrecognized events and the public chat API may have changed
- **AND** known service frames do not affect the count or warning
- **AND** the next structurally valid chat message clears both, even if its content array is empty

### Requirement: Per-connector reconnect and isolation
Each connector SHALL retry on disconnect with exponential backoff up to 30 seconds. A failure in one connector MUST NOT stop other connectors or the HTTP server. Connectors SHALL watch the config store so admin saves take effect without restart. While waiting to retry, the connector status SHALL keep a reason, the retry delay and the consecutive attempt number instead of an empty `reconnecting` state.

#### Scenario: YouTube disconnect
- **WHEN** the YouTube session drops while Twitch is connected
- **THEN** YouTube enters `reconnecting` or `error` and Twitch keeps publishing

#### Scenario: Consecutive YouTube failures
- **WHEN** page bootstrap or chat requests fail twice without a successful chat response
- **THEN** the retries report attempts 1 and 2 with increasing delays
- **AND** the first successful chat response, including an empty poll, or disabling the connector resets the delay and attempt number

#### Scenario: VK retry detail
- **WHEN** a VK session fails and waits for the first retry
- **THEN** the VK status detail names the failure and reports the delay and attempt number
