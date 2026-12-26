## Context
The operator observed incorrect stress on ordinary words with gpt-6-luna. See the [stream findings](../../../docs/research/ai-speech-stress.md).

## Goals
Leave Russian stress to the voice while retaining ё, number and abbreviation expansion and explicit viewer pronunciation.

## Decisions
Clean generated speech once during preparation so review, preview and synthesis agree. Keep the existing accent-insensitive denylist comparison. Preserve recorded takes and avoid extra provider requests.

## Non-Goals
No pronunciation dictionary, pack migration or rewriting of stored speech.
