## ADDED Requirements

### Requirement: Credential entry follows endpoint save
The operator SHALL be able to enter or bind a provider credential only for the saved endpoint.

#### Scenario: Operator edits the endpoint
- **WHEN** the endpoint differs from the saved address
- **THEN** the form explains that the endpoint must be saved and withholds credential actions
- **AND** after saving, the credential status and available actions refresh without navigation.
