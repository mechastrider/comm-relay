## Decisions
Use the existing LLM endpoint and bound credential. Preserve the built-in model when the override is absent and keep fallback enabled by default. Share model resolution between verification, diagnostics and the synthetic test. A test never falls back, publishes, or includes operator data. Preserve quota and rate guards. Keep ordinary full verification for other endpoints.

## Risks
An invalid identifier may cause a paid call to fail. The explicit test reports this separately and the optional fallback is limited to one attempt. Without fallback the existing dock review flow handles uncertainty.
