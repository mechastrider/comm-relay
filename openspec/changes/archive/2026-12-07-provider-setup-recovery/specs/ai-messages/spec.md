## ADDED Requirements

### Requirement: Provider pause recovery during setup
The admin SHALL distinguish a successful provider connection from a pause requiring operator resume.

#### Scenario: Provider is reachable after a credential failure
- **WHEN** a paid connection test succeeds while admission requires explicit resume
- **THEN** the result reports the pause and links to the queue
- **AND** a character preview blocked by a provider pause explains how to resume and links to the queue without contacting a provider

#### Scenario: Operator resumes from the messages dock
- **WHEN** the operator opens the existing queue in the OBS messages dock after fixing the provider
- **THEN** the queue displays its state and offers explicit resume with success or failure feedback.
