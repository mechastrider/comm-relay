# Persistence Schema
## Not applicable
No persisted format changes or migrations. Existing section-scoped atomic config update remains the owner of character data, IDs and image style metadata. Preview audio lives only in the HTTP response and browser blob; no database or filesystem cache is added. Existing media upload ownership and cleanup stay unchanged.
## Verification
Round-trip character saves preserve other characters, image style properties and unrelated provider settings. Preview tests assert no jobs, alerts, audio files or cooldown changes.
