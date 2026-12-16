## ADDED Requirements

### Requirement: In-app connection guidance
The admin SHALL provide localized, initially collapsed, keyboard-operable information under each platform's fields and in About. Reading guidance SHALL leave settings and connection state unchanged.

#### Scenario: Operator reviews connection limits
- **WHEN** the operator expands the notes for Twitch, VK Live, GoodGame or YouTube
- **THEN** the notes explain read-only access, the platform's connection method and relevant limits, with a link to Diagnostics
- **AND** changing the draft YouTube mode updates the open notes immediately between public page access and OAuth API quotas
- **AND** following the link respects the existing unsaved changes prompt

#### Scenario: Operator checks local access and privacy
- **WHEN** the operator expands the notes in About
- **THEN** the notes explain local operation, access over the network, credential storage and the risk of sharing migration backups without displaying any credentials

#### Scenario: Operator creates a Google OAuth client
- **WHEN** the operator opens setup help beside the YouTube client ID in API mode
- **THEN** a localized, keyboard-accessible dialog explains Google Cloud setup, read-only scope, consent, client creation, credential storage and automatic token exchange
- **AND** the operator can copy the exact loopback callback URI with the saved server port or select it manually
- **AND** only exact approved Google Console destinations can open through the system browser action
- **AND** closing the help returns focus without saving the draft or starting OAuth
