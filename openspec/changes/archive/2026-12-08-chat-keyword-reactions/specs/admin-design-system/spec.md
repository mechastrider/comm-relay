## MODIFIED Requirements

### Requirement: Catalog editors share semantic form sections
All React admin forms SHALL group related fields using shared neutral thin-border sections, spacing and heading typography. Commands SHALL show action-specific groups only when applicable. Native inputs SHALL declare their type.
#### Scenario: An optional checkbox group is visible
- **WHEN** a prerequisite selection reveals a list of options
- **THEN** the group uses FormSection or an equivalent shared treatment, including for long labels
- **AND** technical fieldsets that disable controls use explicit borderless styling
#### Scenario: Edit related catalog entries
- **WHEN** an operator switches between greetings, awards and commands
- **THEN** equivalent content, media and appearance groups use the same visual treatment
- **AND** field labels, IDs, validation associations, preview, save and dirty-navigation behavior remain intact
