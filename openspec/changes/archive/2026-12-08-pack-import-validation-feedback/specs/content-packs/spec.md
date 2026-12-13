## ADDED Requirements

### Requirement: Explain import validation failures

Settings and the CLI SHALL report validation fields and reasons when a candidate record cannot be applied to the destination profile. Settings SHALL identify a validation failure separately from the result of comparing two record versions. Reports SHALL retain the versions available for comparison and allow revision of any existing conflict choice.

#### Scenario: An incoming keyword rule has too many alternatives
- **WHEN** an import preview or apply rejects a host record because a keyword rule group exceeds the allowed number of alternatives
- **THEN** the report identifies the rule and group and states the supported range
- **AND** the destination host record is preserved
- **AND** independent applicable records can still be imported
