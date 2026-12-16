---
name: codex-orchestration
description: "Opt-in Codex adapter for one complete project change. Use when explicitly requested by name or selected by project instructions. The session agent implements and verifies by default."
---

# Codex orchestration

Run [change-execution](../change-execution/SKILL.md) once with the current
session as owner. Explicit invocation authorizes its in-repository cycle.
For ordinary task intake use [work-intake](../work-intake/SKILL.md).

- Keep the session model and reasoning effort. Start work locally without
  resolving unused roles or requiring collaboration tools.
- Consult [model routing](references/model-routing.md) only when delegation
  is justified. Respect runtime permissions and explicit limits.
- For independent review use a fresh read-only context and the
  [shared checklist](../change-execution/references/review.md). Never resume
  the implementer as reviewer. If required independence is unavailable,
  report the outstanding gate.
- Use the shared status report. Include model changes only when relevant.
