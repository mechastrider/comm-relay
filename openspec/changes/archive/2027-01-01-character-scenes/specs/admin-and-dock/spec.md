## ADDED Requirements

### Requirement: Pending approval attention in the messages dock
The OBS messages dock SHALL highlight Approvals and its count while any AI request awaits review. Indication SHALL be silent, preserve the current tab and keyboard focus, and contain no message text.
#### Scenario: An answer needs review while conducting a scene
- **WHEN** a new pending request appears outside the Approvals tab
- **THEN** the tab pulses briefly unless reduced motion is requested and a streamer request also gets a brief localized explanation
- **AND** repeated snapshots do not restart the signal, but a new ID at the same count can
#### Scenario: Resolve or recover
- **WHEN** the operator opens Approvals
- **THEN** the pulse and transient explanation stop, with the count remaining highlighted until the last review leaves the queue
- **AND** an unavailable snapshot shows an unknown count and recovery with the same IDs does not repeat the pulse
