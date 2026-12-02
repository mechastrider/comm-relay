# Proposal

## Why

Select the target before invoking the model. Reuse the existing bounded work queue, revision checks, provider backoff, independent verification and local audio scheduling. Separate the reply instruction from viewer speech.

## What Changes

Characters have a stable ID, label, role, selection context, voice, default artwork and described variations. The commands workspace provides prepared reactions and opt-in character bindings.

## Capabilities

- Modified: `ai-messages`.
