## ADDED Requirements

### Requirement: Readable historical message details

Admin history SHALL identify the selected job by time, final status and available character identity and portrait, compare original and banner text, and show distinct spoken text. It SHALL present provider attempts in recorded order with stage, model, timing and outcome. Saved LLM messages SHALL be readable in role order alongside the recorded result and original JSON.

#### Scenario: Inspect a completed reply
- **WHEN** an operator opens a completed character reply in history
- **THEN** its selected portrait and available texts appear above expandable provider calls
- **AND** opening a captured call shows its saved request and result without another provider request

#### Scenario: Inspect an incomplete record
- **WHEN** a historical record lacks a portrait or a capture, or contains a failed attempt
- **THEN** available message content and metrics remain readable and recorded failure information is prominent
