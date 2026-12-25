## ADDED Requirements

### Requirement: Portable achievement collections
V2 transfers SHALL resolve `achievement_all` subject_ids as achievement dependencies recursively and validate the resulting profile graph.

#### Scenario: Forward references
- **WHEN** a selected collection precedes its requirements
- **THEN** validation, preview and transfer resolve them independently of file order and preserve IDs on export

#### Scenario: External requirement
- **WHEN** a requirement is absent from the pack
- **THEN** validation lists it as external and import requires a matching destination or reports a conflict

#### Scenario: Invalid chain
- **WHEN** importing a chain would create a cycle including an existing profile record or leave an unresolved dependency
- **THEN** preview and apply report the problem without committing a partial achievement chain

## MODIFIED Requirements

### Requirement: Portable fixed character reply list
A `character_reply_count` achievement record with `subject_ids` SHALL preserve the fixed set and resolve each ID using character dependency selection and import validation.

#### Scenario: Restore a selected cast
- **WHEN** an operator exports and imports a fixed-list achievement into a fresh profile
- **THEN** the restored rule references the same character IDs and exports with the same dependencies

For example, `achievements/all_frequencies.json` in the MW5 pack can contain:

```json
{
  "id": "all_frequencies",
  "name": "На всех частотах",
  "enabled": true,
  "announce": true,
  "metric": "character_reply_count",
  "subject_ids": ["jake", "ryana", "fahad", "malthus", "bounty_hunter", "rom"],
  "target": 6,
  "repeatable": false
}
```

The same fields are accepted by the achievement create/update actions. Omit
`subject_id` for a fixed list. The target defaults to the size of the list and
must match it when supplied with a positive value. Exports use sorted IDs.
Omitting `subject_ids` retains ordinary reply counting for one or all characters.
