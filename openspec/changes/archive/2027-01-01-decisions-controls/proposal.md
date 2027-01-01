## Why
A hard-coded verification model and an implicit fallback hide access problems and potential extra costs.

## What Changes
Expose the Decisions model, an isolated paid test and an optional fallback for direct OpenAI.

## Capabilities
### Modified Capabilities
- ai-messages

## Impact
The local LLM profile owns both settings. The existing provider test action accepts a decisions profile. No changes to content packs, keys or client integrations.
