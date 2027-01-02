## ADDED Requirements

### Requirement: Recording compatibility
A take SHALL match on character, exact text, resolved voice and delivery. A portrait-only edit with equivalent speech settings SHALL preserve audio.
#### Scenario: Compatible visual edit
- **WHEN** a portrait changes during or after recording without changing effective speech inputs
- **THEN** the take remains usable and missing-only generation skips it
- **AND** unavailable artwork blocks live presentation while preserving local audition
#### Scenario: Accept a previous recording
- **WHEN** an operator finishes listening to an outdated take and confirms the displayed differences
- **THEN** keep the file and bind it to the current inputs without synthesis
- **AND** reject stale revisions, changed targets and invalid files without replacing the take
