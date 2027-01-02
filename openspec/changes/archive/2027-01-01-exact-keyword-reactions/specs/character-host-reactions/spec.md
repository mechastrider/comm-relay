## ADDED Requirements

### Requirement: Whole-message keyword rules
The editor and service SHALL support optional exact_match with one group of full alternatives, no typo matching and optional priority_over_names. Both flags default off. Free checks, private previews and admission SHALL share matching. Priority SHALL require exact mode.

#### Scenario: Check a full alternative
- **WHEN** a viewer writes an alternative with changed case, whitespace or trailing sentence punctuation
- **THEN** the rule matches and retains the original matched spelling and offsets
- **AND** extra words, internal punctuation changes, typos and explicit commands do not match

#### Scenario: Competing keyword rules
- **WHEN** enabled priority alternatives match the complete input
- **THEN** only the first matching priority rule supplies the candidate and allowed images
- **AND** normal keyword limits, moderation, possible silence and OBS review still apply

#### Scenario: An address shadows a draft
- **WHEN** a draft sample matches both a non-priority keyword and a configured first-word address
- **THEN** the free check returns shadowed_by_name and the editor warns that live chat will use the address
