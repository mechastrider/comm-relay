## Context
First-word routing can consume an entire call sign.
## Goals / Non-Goals
Make exact routing predictable. Quest settlement and guaranteed playback remain research.
## Component / Process / IPC Boundaries
Share Go matching across local checks, preview, admission, history and WS classification. Keep the existing POST endpoints.
## State and Event Flow
The first priority match owns one ordinary keyword attempt, even if admission fails. Preserve viewer accounting. Explicit commands remain reserved.
## Threading / Async / Cancellation
Use existing snapshots, keyword queue and cancellation.
## Security and Trust Boundaries
Keep bot exclusions, moderation, candidate image checks and budgets.
## Decisions and Alternatives
One group of complete alternatives avoids ambiguous order in conjunctive groups. Global keyword priority would misroute ordinary questions.
## Risks / Trade-offs
An earlier priority match shadows later rules. Explain ordering in the editor.
