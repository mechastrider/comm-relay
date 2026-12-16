## Status details

- [x] Add `status.RetryDetail` and preserve detail in `Registry.SetConnectionDetail`.
- [x] VK: keep reason, retry delay and attempt while reconnecting.
- [x] VK: map token, rejection and generic failures to distinct reasons.
- [x] VK: classify frames, warn on consecutive unrecognized payloads and reset on chat.
- [x] VK: return Centrifuge error envelopes as `errWSRejected`.
- [x] GoodGame: keep reason, retry delay and attempt while reconnecting.
- [x] Admin: show connector detail and last error in the status pill tooltip.
- [x] Locales: add the missing `platform.reconnecting` label.

## Connection guidance

- [x] Add localized disclosures for Twitch, YouTube, VK Live, GoodGame and About.
- [x] Follow the draft YouTube mode and link to Diagnostics through the draft guard.
- [x] Verify keyboard access, localized layouts, validation and navigation.
- [x] Add YouTube OAuth setup steps, system-browser links and the configured callback URI.
- [x] Verify allowed destinations, copy fallback, draft preservation and keyboard focus.

## Tests

- [x] `status.RetryDetail` formatting.
- [x] VK reconnect detail after a failed session.
- [x] VK degraded detail after unrecognized events.
- [x] VK frame classification and protocol error parsing.
- [x] Verify VK schema changes, warning recovery and rejection text suppression.
- [x] Verify consecutive YouTube bootstrap failures, successful recovery and retry cap behavior.

## Documentation

- [x] README (RU and EN): limitations section and VK setup note.
- [x] CHANGELOG under `Unreleased`.
- [x] OpenSpec delta and canonical spec sync after verification.
