## Why

Operators can take the pack version one record at a time today. Restoring a pack with many local edits requires repeating that decision for every record.

## What Changes

- Add a one-time import option for taking the pack version across the selected records.
- Preview replacements and require the operator to apply that plan in Settings.
- Offer the same selection in the pack CLI.
- Report configuration field errors in standalone pack validation. Allow up to 32 alternatives per keyword group and instructions of up to 2000 characters.

## Capabilities

### Modified Capabilities

- `content-packs` — bulk replacement during import.
- `character-host-reactions` — increased keyword-rule limits.

## Impact

The Settings import dialog, import request and CLI gain the option. The portable files, export format and Git backup contents follow the existing contract.
