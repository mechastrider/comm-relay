## Context
The operator observed incorrect stress on ordinary words with gpt-6-luna. See the [stream findings](../../../../docs/research/ai-speech-stress.md).

## Goals
Leave Russian stress to the voice while retaining ё, number and abbreviation expansion and explicit viewer pronunciation.

## Decisions
Use prompt guidance alone. The returned text has no reliable provenance for individual accents, so filtering could erase operator corrections. Investigate specific failures only if they recur during streaming. Keep the existing accent-insensitive denylist comparison. Preserve recorded takes and avoid extra provider requests.

## Non-Goals
No pronunciation dictionary, pack migration or rewriting of stored speech.
