# goodgame-chat Specification

## Purpose

Read one public GoodGame channel as a guest and deliver its live chat to CommRelay.

## Requirements

### Requirement: Guest chat connection

CommRelay SHALL allow an operator to enable one public GoodGame channel by name or GoodGame page URL and SHALL expose its connection state without requiring credentials.

#### Scenario: First setup
- **WHEN** the operator saves a valid GoodGame channel and enables it
- **THEN** the connector resolves the channel and joins as a guest
- **AND** it reports connected after the server acknowledges the join

#### Scenario: Existing installation
- **WHEN** settings omit GoodGame
- **THEN** the connector is disabled

### Requirement: Live message delivery and recovery

The connector SHALL publish live public messages as unified chat events with platform `goodgame`, upstream viewer identity, display name, text, timestamp and a stable message ID.

#### Scenario: A viewer speaks
- **WHEN** a live message arrives for the joined room
- **THEN** the operator and OBS surfaces receive it through the shared chat pipeline

#### Scenario: Interrupted session
- **WHEN** the connection drops and a retry succeeds
- **THEN** the connector rejoins without replaying history or republishing recently seen message IDs

#### Scenario: Operator changes the connection
- **WHEN** the channel changes or the connector is disabled
- **THEN** the old session closes and the connector follows the saved settings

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
