## ADDED Requirements

### Requirement: Portable fixed character reply list
An achievement record with subject_ids SHALL preserve the fixed set and resolve each ID using character dependency selection and import validation.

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

## MODIFIED Requirements

### Requirement: Portable character achievements and icons
Achievements SHALL carry optional icon media, rule subjects and stable IDs through both Settings and CLI transfer. An absent icon field in an incoming record MUST preserve existing local artwork when that record is applied.

#### Scenario: Restore character achievement artwork
- **WHEN** a streamer exports a rule specific to a character and imports it into a fresh profile
- **THEN** the character dependency and both records' media travel with the rule by default
- **AND** a subsequent export preserves the same IDs and artwork without exporting viewer activity

#### Scenario: Transfer an any-character rule
- **WHEN** the reply-count rule omits both subject_id and subject_ids
- **THEN** no character definition is required
