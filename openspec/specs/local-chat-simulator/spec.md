# local-chat-simulator Specification

## Purpose

Exercise viewer and operator workflows locally with real chat processing in an isolated profile.

## Requirements

### Requirement: Launch an isolated local chat instance

Both launchers SHALL accept `-simulate` and use the ordinary profile's server port on loopback with real chat connectors disabled. Desktop SHALL open the simulator in the browser after readiness and the server SHALL report its URL.

#### Scenario: Reuse the OBS scene

- **WHEN** the operator closes the ordinary instance and starts simulation
- **THEN** existing local OBS sources and docks use their unchanged URLs and the simulator page is available at /simulator/
- **AND** public settings, catalogs and referenced media are refreshed from the ordinary profile at launch without importing credentials, viewers, sessions or contract results
- **AND** simulation writes stay in the persistent chat-simulator child profile

#### Scenario: Live instance still running

- **WHEN** the ordinary profile is in use
- **THEN** simulation fails without opening a browser or selecting another port

### Requirement: Reset test activity in the simulator

Only the simulator SHALL offer confirmed resets on its chat page and accept same-origin loopback JSON reset actions. Resets SHALL preserve ordinary profile data, simulation settings, catalogs and media. The page SHALL show success or a recoverable error without a restart.

#### Scenario: Reset a selected viewer
- **WHEN** the operator confirms the action beside the actor selector
- **THEN** the selected actor keeps their identity but loses their XP, activity statistics, award and achievement history, command cooldowns and recent messages
- **AND** other actors keep their progress and the current session continues
- **AND** an actor sharing a merged viewer record is rejected without changing any data

#### Scenario: Reset all test activity
- **WHEN** the operator confirms the separate destructive action below the achievement form
- **THEN** all test viewers, recent messages, sessions, recaps and contract outcomes are cleared and a fresh session starts
- **AND** cancelling either confirmation sends no reset request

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
