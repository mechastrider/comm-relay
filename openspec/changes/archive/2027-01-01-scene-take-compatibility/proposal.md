## Why
Changing portraits needlessly invalidates paid recordings even when synthesis inputs are identical.

## What Changes
Compare character ID, exact text, effective voice ID and effective delivery. Allow explicit reuse after listening to an existing file.

## Capabilities
### Modified Capabilities
- character-scenes
- content-packs

## Impact
Optional take_inputs stores character, text, voice_id, delivery and image alongside audio and take. Image is explanatory only. Exclude all three recording fields from the authored revision. No version discriminator, migration or automatic pack rewrite. Previously generated signatures require separate reconciliation.
