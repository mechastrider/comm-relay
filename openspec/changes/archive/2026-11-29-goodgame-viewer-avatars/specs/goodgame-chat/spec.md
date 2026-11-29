## ADDED Requirements

### Requirement: Public viewer avatars
The connector SHALL enrich public chat messages with available GoodGame profile avatars by viewer ID without delaying message delivery or requiring credentials.

#### Scenario: Known room member speaks
- **WHEN** the joined room supplied the author's avatar in its roster or streamer metadata
- **THEN** the connector includes the GoodGame image URL on the author's first live message after receiving that metadata

#### Scenario: Unknown author speaks
- **WHEN** the author's avatar is unknown
- **THEN** the connector publishes the message immediately and attempts a bounded background lookup
- **AND** subsequent messages use the resolved avatar when available
- **AND** missing images and profile service errors do not interrupt chat
