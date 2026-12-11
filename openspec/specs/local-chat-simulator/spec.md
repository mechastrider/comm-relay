# local-chat-simulator Specification

## Purpose

Exercise viewer and operator workflows locally with real chat processing in an isolated profile.

## Requirements

### Requirement: Launch an isolated local chat instance

Both launchers SHALL support an opt-in simulator with a dedicated persistent profile, loopback listener and no real chat connectors. The desktop launcher SHALL open the chat in the system browser after startup; the server SHALL report its URL.

#### Scenario: Operator runs both instances

- **WHEN** the operator launches the simulator while the ordinary instance is running on its default port
- **THEN** the simulator listens on 127.0.0.1:17879, owns the chat-simulator child profile and exposes its chat page and send action only in that instance
- **AND** ordinary OBS sources and viewer records remain isolated

### Requirement: Test messages follow the full chat pipeline

The simulator SHALL publish ordinary chat events using platform simulator, a stable actor identity, unique message ID and server timestamp. The submission form SHALL support keyboard operation, acknowledge accepted messages and preserve a draft on failure.

#### Scenario: Operator exercises a reward from the OBS dock

- **WHEN** a selected actor sends a message and the operator opens the simulator's messages dock
- **THEN** the dock shows the actor and message with its standard actions and confirmation or failure feedback
- **AND** granting a reward updates the test viewer and produces the usual test-instance overlay event

#### Scenario: Operator returns to the simulator

- **WHEN** the simulator restarts with the same profile
- **THEN** the fixed actors retain their identities, accumulated points and session history

#### Scenario: Invalid submission

- **WHEN** an unknown actor or empty message is submitted
- **THEN** the server rejects the request before publishing any chat event

#### Scenario: Operator tests a complex nickname

- **WHEN** the operator enters a nickname of up to 64 Unicode code points for a selected actor and submits a line
- **THEN** the simulator SHALL use the nickname as both username and display name, preserving internal spaces, punctuation and Unicode characters
- **AND** the actor retains the same user ID and accumulated rewards across renames
- **AND** an omitted or blank nickname uses the actor's original username and display name

### Requirement: The simulator can unlock a selected achievement
The simulator SHALL allow an operator to select an actor and catalog achievement and invoke an explicit unlock independently of its condition. The simulator-only action SHALL persist unlock history in its isolated profile and play the recognition banner.

#### Scenario: Rehearse a one-time achievement twice
- **WHEN** the operator unlocks the same one-time revision twice for one actor
- **THEN** both rehearsals show the banner and the actor retains one occurrence in history
