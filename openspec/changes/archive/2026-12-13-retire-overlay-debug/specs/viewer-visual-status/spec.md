## MODIFIED Requirements

### Requirement: Authoritative bounded snapshots
The server SHALL expose a read-only bounded status lookup for up to 100 platform/user-id pairs, returning their canonical viewer, current level and session id and remaining/capacity values. No lookup SHALL grant XP or create identities. Remaining uses SHALL reuse committed social-use accounting. Clients SHALL refresh after messages and command outcomes, on restoration/reconnect, and at least every five seconds while displaying known identities. Repeated identities MUST share state. Sample preview surfaces MUST use synthetic data without live status lookup.

#### Scenario: Session reset and level edit
- **WHEN** a new stream starts or level quotas change
- **THEN** visible magazines refresh from server state within five seconds without a page reload
- **AND** remaining uses equal max(0, current capacity minus committed uses in the open session)

#### Scenario: Read failure
- **WHEN** the lookup fails or an identity is unknown
- **THEN** the client hides unavailable visual state, preserves the message and retries without inventing charges

#### Scenario: Reload and linked identities
- **WHEN** an OBS source reloads after a linked viewer spent charges on another platform
- **THEN** restored messages show the shared canonical viewer's current remaining uses
