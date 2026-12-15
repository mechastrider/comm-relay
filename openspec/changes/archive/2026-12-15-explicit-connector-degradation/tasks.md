## Status details

- [x] Add `status.RetryDetail` and preserve detail in `Registry.SetConnectionDetail`.
- [x] VK: keep reason, retry delay and attempt while reconnecting.
- [x] VK: map token, rejection and generic failures to distinct reasons.
- [x] VK: classify frames, warn on consecutive unrecognized payloads and reset on chat.
- [x] VK: return Centrifuge error envelopes as `errWSRejected`.
- [x] GoodGame: keep reason, retry delay and attempt while reconnecting.
- [x] Admin: show connector detail and last error in the status pill tooltip.
- [x] Locales: add the missing `platform.reconnecting` label.

## Tests

- [x] `status.RetryDetail` formatting.
- [x] VK reconnect detail after a failed session.
- [x] VK degraded detail after unrecognized events.
- [x] VK frame classification and protocol error parsing.

## Documentation

- [x] README (RU and EN): limitations section and VK setup note.
- [x] CHANGELOG under `Unreleased`.
- [x] OpenSpec delta and canonical spec sync after verification.
