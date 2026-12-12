# Design

## Decisions

Keep dictionary switches and articles in the profile AI settings. Store articles separately in v2 packs so independent edits can merge. Retrieve at preparation time and freeze the selected facts for verification. Normalize tokens, reuse the existing one-edit distance and prefer longer exact phrases over overlapping general aliases. Keep short aliases case-sensitive. Limit selection to four articles and 4096 bytes of reference text. For an explicit follow-up, resolve the previous dispatched exchange’s article IDs against enabled dictionaries again.
