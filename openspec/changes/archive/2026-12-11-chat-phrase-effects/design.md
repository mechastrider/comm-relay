## Context
Viewer actions already own the animation parameters and commands. Character reactions already recognize natural language locally.

## Goals
Let an ordinary chat message start a configured effect and remain eligible for ordinary activity, greetings and character reactions.

## Decisions
- Use the existing local word matcher for character reactions, draft checks and live effects so spelling behavior stays identical.
- Evaluate enabled actions in trigger order. Launch the first available match per message so the dock identifies a single outcome.
- Share active animation deadlines with manual commands. Keep an additional automatic pause per effect kind across all viewers and platforms. Only a successful automatic start consumes this pause.
- Store authored settings with their command. A missing field preserves a rule on compatible updates. Explicitly disabling it retains its authored groups.

## Non-Goals
AI interpretation, custom animation assets and platform-specific rules are outside this change.
