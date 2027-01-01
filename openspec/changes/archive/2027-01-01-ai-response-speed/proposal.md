## Why
Two serial generation requests delay live dialogue. Operators need a choice between one-pass moderation and independent verification.

## What Changes
Add global Chat Completions tier and reasoning settings and optional secondary verification for all generated speech.

## Capabilities
### Modified Capabilities
- ai-messages

## Impact
Existing and new profiles default to one pass. No pack format changes. Decisions uses the existing direct OpenAI credentials. No additional credential, overlay or client requirements.
