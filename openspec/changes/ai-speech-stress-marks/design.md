## Context
Russian homographs sound wrong without context.
## Goals
Use ё and contextual U+0301 in synthesized Russian segments only. Compare stop words without stress marks.
## Decisions
The combining accent is a pronunciation hint. Strip U+0301 on both sides of denylist matching and preserve it in TTS requests. Reuse prepared segments without extra provider requests. The model receives pronunciation guidance without changing display text or recorded cues.
## Non-Goals
No speech detection or pack migration.
