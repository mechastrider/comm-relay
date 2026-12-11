## MODIFIED Requirements

### Requirement: New stream requires confirmation
The admin chrome SHALL offer a New stream action requiring confirmation with an optional title. Settings Data SHALL offer the default-on automatic start checkbox alongside the stats day reset hour and save it with the section.

#### Scenario: Name a manual stream
- **WHEN** the operator opens New stream
- **THEN** the dialog requests `GET /api/sessions/title-suggestion` and fills the title only if it is still unedited
- **AND** confirming posts the current title, including an empty title; session leaderboard and Audience session counters reset while day and all-time counters remain


#### Scenario: Accidental click
- **WHEN** the operator activates New stream and dismisses the confirmation
- **THEN** the current session stays open and session counters are unchanged

#### Scenario: Confirmed new stream
- **WHEN** the operator confirms New stream
- **THEN** the client calls `POST /api/sessions/start` and session totals on the Audience view are empty

#### Scenario: Prefill does not overwrite an edit
- **WHEN** a title suggestion arrives after the operator has changed the title field
- **THEN** the edited title stays in the field

#### Scenario: Watch the automatic transition in the OBS messages dock
- **WHEN** the saved rule starts a stream during chat ingest
- **THEN** the triggering chat and refreshed session leaderboard follow the existing live delivery paths without a confirmation step
