## Context

Preparation, preview and independent verification share generationPolicy. Keyword moderation runs during preparation.

## Goals / Non-Goals

Preserve persona, moderation and operator guidance across modes. Keep speech and host events independent.

## Decisions

Select instructions by Utterance.Kind. Share safety, lore and output constraints. Keep clarification questions specific to direct dialogue. Inferring intent from text would be unreliable because the command has already been parsed.

## Risks / Trade-offs

Models may vary in tone. Test the instructions deterministically and compare the same topic in both preview modes when evaluating a model.
