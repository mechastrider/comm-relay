# Runtime

Desktop and headless use the same local POST actions. POST /api/ai-messages/check-keywords accepts draft rules and text. POST /api/ai-messages/preview accepts a single matched draft keyword rule and text. The queue uses keyword_reaction jobs and the existing alert channel.
