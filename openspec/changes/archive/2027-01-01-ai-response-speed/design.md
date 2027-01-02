## Decisions
Keep primary moderation and local guards mandatory. Default provider options are omitted from requests. Explicit speed controls apply to compatible Chat Completions requests only. Use a single choice question on the direct OpenAI endpoint. Record each attempt separately. Other endpoints use the existing verifier directly. Preserve the job deadline, cancellation, private traces, immutable approval and operator visibility. Secondary errors lead to manual review, never automatic approval.

## Risks
Fast can increase cost. One-pass moderation lacks an independent check. Explain both tradeoffs in settings. Confirm against deterministic HTTP doubles without spending operator credits.
