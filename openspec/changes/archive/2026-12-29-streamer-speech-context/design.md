## Context
External dialogue already identifies the streamer and can include scene history.

## Goals / Non-Goals
Keep replies natural without rewriting input or extending scene memory.

## Decisions
Use the existing streamer branch shared by generation and optional verification. Keep moderation on original text. A separate correction pass would add latency and a fixed substitution list could corrupt unrelated games.

## Risks / Trade-offs
Context can be misleading. Preserve explicit details and clarify material ambiguity. Evaluate on stream and revert the instruction if it encourages guessing.
