## MODIFIED Requirements

### Requirement: Addressed dialogue memory

The system SHALL select up to the configured count and UTF-8 byte budget of prior dispatched exchanges for the same stable viewer, character ID and stream session. It SHALL preserve chronological order and remove oldest whole pairs to respect the budget. Defaults SHALL be three pairs and 3,000 bytes including the per-pair allowance. A count of zero SHALL turn dialogue memory off.

#### Scenario: Viewer follows up through an alias
- **WHEN** a viewer addresses the same character through another trigger during the stream
- **THEN** preparation and independent verification use the same selected exchanges
- **AND** the job records the selection

#### Scenario: Session changes or history is cleared
- **WHEN** the operator starts a new stream or clears completed history
- **THEN** subsequent requests exclude the previous conversation, while restarting within the same stream preserves retained exchanges

## ADDED Requirements

### Requirement: Optional chat context for addressed replies

The system SHALL offer independent controls for exact Twitch quotes and recent chat. Both SHALL default to disabled. The recent message lookback SHALL be configurable and SHALL default to 60 seconds. Both forms of chat context SHALL use a separate byte budget from dialogue memory. Context SHALL include authors and text of eligible messages from the same chat and stream session before the triggering message. Hidden, deleted, command and service messages SHALL be ineligible.

#### Scenario: A Twitch viewer replies to a retained message
- **WHEN** exact quoting is enabled and Twitch identifies an eligible message still available locally
- **THEN** preparation and independent verification include that quote
- **AND** the recent chat excerpt is omitted

#### Scenario: The exact quote is unavailable or disabled
- **WHEN** recent chat is enabled and the character request has no eligible exact quote
- **THEN** preparation and independent verification include up to the configured number of eligible recent messages in chronological order within the saved lookback and separate byte budget

#### Scenario: Inspect context in the OBS Messages dock
- **WHEN** the operator opens the context for an addressed reply in the existing OBS Messages dock
- **THEN** the dock shows selected exchanges and any exact quote or recent messages with authors
- **AND** any load failure can be retried from the same disclosure
