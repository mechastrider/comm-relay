## ADDED Requirements

### Requirement: Keyword rule authoring limits

A keyword rule SHALL allow 1–32 phrase alternatives per group and an instruction of 1–2000 characters. Settings and content pack transfers SHALL use these limits when validating rules.

#### Scenario: Save a longer keyword rule
- **WHEN** an operator saves a keyword rule with 18 phrase alternatives in a group and a 1064-character instruction and its other fields are valid
- **THEN** the rule is saved with all alternatives and the full instruction
- **AND** importing or exporting the rule preserves those values
