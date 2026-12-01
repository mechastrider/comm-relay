## MODIFIED Requirements

### Requirement: Process listens on a configurable local HTTP address
The system SHALL listen for HTTP on the configured `server_port` (default `17877`) unless an explicit listen address override is provided. The default product URL SHALL be loopback (`127.0.0.1`) so the relay stays a local OBS helper rather than a public service.

#### Scenario: Default listen port
- **WHEN** CommRelay starts with a fresh profile
- **THEN** it listens on port `17877`

#### Scenario: Explicit listen override
- **WHEN** the operator starts the server with an address override such as `-addr 127.0.0.1:<port>`
- **THEN** the process binds that address instead of `server_port`

### Requirement: Viewer store is opened beside config and must migrate before serving
The system SHALL keep viewer identities and counters in a SQLite file named `comm-relay.db` in the profile directory. On start it SHALL apply pending schema migrations to that file. If the file cannot be opened or migrations fail, the process MUST NOT begin serving HTTP. Operator settings SHALL persist in the same database.

#### Scenario: First launch with config directory
- **WHEN** CommRelay starts and `comm-relay.db` is absent from the profile directory
- **THEN** the database file is created, migrations apply, and HTTP serving begins

#### Scenario: Migration failure
- **WHEN** schema migration fails on start
- **THEN** the process exits with an error and does not bind the listen address
