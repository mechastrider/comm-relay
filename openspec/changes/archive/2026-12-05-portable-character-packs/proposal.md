## Why

Operators need to restore a curated AI character catalog on another PC while retaining the destination profile's other data.

## What Changes

- Export saved character settings and portraits into an existing content pack.
- Validate and apply the character catalog through the existing pack CLI.

## Capabilities

### New Capabilities

### Modified Capabilities

- `ai-messages`: export, validate, and restore portable character packs.

## Impact

The content-pack CLI reads the saved SQLite profile and installed overlay assets. The separate operator pack contains versioned character settings and portable portrait files.
