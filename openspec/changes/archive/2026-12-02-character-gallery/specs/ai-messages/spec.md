## ADDED Requirements

### Requirement: Character reply previews are isolated and bounded
The system SHALL support explicit paid previews for a saved character, including while chat participation is disabled. Previews MUST target that character before preparation, independently verify the result, enforce existing text, denylist and audio limits, and synthesize only an allowed reply. Previews SHALL share the single provider-work slot and respect backoff. They MUST NOT enqueue production jobs, broadcast alerts, persist audio or consume viewer cooldowns.

#### Scenario: Successful local preview
- **WHEN** valid input and a configured character are submitted with no provider work active
- **THEN** the caller receives verified text, selected image, bounded audio and duration
- **AND** no production event or job is created

#### Scenario: Rejected, busy or canceled preview
- **WHEN** moderation requires review or rejects a reply
- **THEN** the caller receives the decision and reason without audio or a live approval action
- **WHEN** another provider operation is active or input is invalid
- **THEN** the request fails before spending
- **WHEN** the request is canceled or configuration changes during processing
- **THEN** stale results are not returned and the provider slot is released
