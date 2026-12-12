## ADDED Requirements

### Requirement: Published AI response progress
The system SHALL count each dispatched addressed reply or keyword reaction once for its originating viewer against all specified response type, character, character-scoped image and selected rule filters.

#### Scenario: Published AI response progress
- **WHEN** a published keyword reaction satisfies two enabled achievements
- **THEN** both unlocks share one progression bundle and addressed reply counts are unchanged

#### Scenario: Set a dispatch condition
- **WHEN** an operator selects `ai_response_count` in Audience or posts an achievement
- **THEN** optional `response_type` accepts `character_reply` or `keyword_reaction`, `character_id` identifies the final speaker, `image_id` identifies an image owned by that speaker, and `rule_id` identifies the selected keyword rule
- **AND** an omitted filter accepts all values, changing a filter creates a revision, and the usual target, repeatable and secret settings apply

#### Scenario: Publish after review
- **WHEN** a queued or approved job reaches the committed dispatch transition
- **THEN** its final prepared result supplies the stable IDs and the originating viewer owns the fact across restart and viewer merges
- **AND** replay cannot produce another increment, and preview, greeting, speech, skip, reject or cancellation before dispatch cannot insert a fact

#### Scenario: Upgrade and reconcile
- **WHEN** a profile upgrades or new definitions are reconciled
- **THEN** the durable addressed history supplies response type and character, and retained dispatched audits can additionally supply image and selected rule for a resolved viewer
- **AND** missing evidence never satisfies a specific filter, historical unlocks are silent, and a live response only announces a threshold crossed by that response
