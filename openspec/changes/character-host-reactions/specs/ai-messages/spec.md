## MODIFIED Requirements

### Requirement: Character reply previews are isolated and bounded
Saved-character previews SHALL independently verify and synthesize an allowed reply or phrase, even with chat participation disabled. They SHALL enforce live text, denylist and audio limits, share the provider slot and respect backoff. Previews MUST NOT enqueue production jobs, broadcast, persist audio or consume cooldowns. Selecting an emotion SHALL constrain the catalog and resolve its voice locally.

#### Scenario: Rehearse a reply in Studio
- **WHEN** the operator selects the character reply sample in the Studio alert preview
- **THEN** the isolated alert frame plays a timed dialogue in the selected theme and dimensions without provider setup
- **AND** an explicitly confirmed saved-character rehearsal can replace the sample with its allowed response, presentation and audio
- **AND** replay reuses the result locally without another provider call or live broadcast

#### Scenario: Successful local preview
- **WHEN** valid input and a configured character are submitted with no provider work active
- **THEN** the caller receives verified text, selected image, bounded audio and duration
- **AND** no production event or job is created

#### Scenario: Rejected, busy or canceled preview
- **WHEN** moderation requires review or rejects a reply
- **THEN** the caller receives the decision and reason without audio or a live approval action
- **WHEN** another provider operation is active or input is invalid
- **THEN** the request fails before spending
- **WHEN** the request is canceled or configuration changes during processing
- **THEN** stale results are not returned and the provider slot is released

### Requirement: Built-in speech readiness and persistent stop
Interactive Settings SHALL show speech readiness. Paid admission requires configured providers and eligible media. Incomplete setup SHALL allow unrelated saves. Existing conflicts with either trigger keep their route until renamed, and new conflicts MUST be rejected. Stop SHALL persist and cancel pending work and playback while retaining character bindings. Resume SHALL validate readiness.

#### Scenario: Discover viewer speech in the command catalog
- **WHEN** an operator opens Interactive Settings on a clean profile
- **THEN** the page shows readiness and provides access to provider settings

#### Scenario: Stop across restart
- **WHEN** the operator stops speech in admin or the OBS dock and restarts
- **THEN** new AI requests remain stopped until explicit resume
- **AND** canceled jobs and playback do not replay

### Requirement: Configurable time to read voiced banners
The operator SHALL be able to set a shared 0–60 second hold for viewer speech and character reply banners in Interactive → Settings. Missing configuration defaults to four seconds.

#### Scenario: Character finishes speaking
- **WHEN** a two-second reply is dispatched with a seven-second hold
- **THEN** the banner timer runs for nine seconds and audio starts immediately
