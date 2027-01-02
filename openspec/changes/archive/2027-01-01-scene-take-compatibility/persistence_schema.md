## Persistence
Optional take_inputs stores character, text, voice_id, delivery and image alongside audio and take. Image is explanatory only. Exclude all three recording fields from the authored revision. No version discriminator, migration or automatic pack rewrite. Previously generated signatures require separate reconciliation.

## Pack maintenance

For a compatible recording, take is lowercase hexadecimal SHA-256 of Go encoding/json.Marshal on the ordered string array [character ID, literal text, effective voice ID, effective delivery]. Preserve whitespace, stress marks and the standard Go JSON escapes. Resolve voice and delivery independently from nonempty portrait overrides, falling back to character defaults. The original image ID stays in take_inputs.image for display only. Matching file names alone do not prove compatibility. Keep uncertain recordings for audition. Existing pack recalculation is outside this change.
