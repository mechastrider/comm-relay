## Decisions

### Keep the existing state set

The change reuses `reconnecting`, `connected` and `error` instead of adding a `degraded` state. A new state would touch the HTTP status contract, the admin type union, translations and every consumer for little gain. The detail string carries the nuance while the state stays truthful: retrying, connected with a warning, or failed configuration.

### One shared retry detail formatter

`status.RetryDetail` formats `reason. Retrying in <delay> (attempt N).` for all four connectors. The backoff tracks attempts independently of the delay cap. Confirmed connections reset both values. YouTube waits for a successful chat response in page, REST and gRPC modes. The reason is always bounded and secret-free; raw errors still go through `status.SanitizeError` into `last_error`.

### Classify frames before mapping

`parseWSMessage` separates protocol/service frames from chat frames and unrecognized payloads. Protocol frames stay quiet at `Debug`. Consecutive unrecognized payloads are counted and logged at `Warn` on the first frame and then every threshold, and the status detail is raised after ten. A valid chat frame resets the counter. This detects the dangerous case where the socket is healthy but the event schema changed.

### Parse Centrifuge error envelopes

The pubsub protocol returns an `error` object for rejected connects and subscriptions. The read loop now returns that as an error wrapping `errWSRejected` with only the numeric code, so the operator sees "rejected" instead of a generic read failure.

### Explain limits where operators configure chat

Use native details and summary with the same neutral styling in Settings and About. Select YouTube notes from the current form value so switching modes keeps the disclosure open. Use the existing router for Diagnostics so the draft guard remains in effect. No live operator decision or OBS dock change is involved.

### Google OAuth setup help

Use the shared dialog and system browser action for the six fixed Google Cloud destinations. Reject arbitrary paths and query strings. Show the callback derived from the same saved server port as the OAuth handler. Keep credentials and login separate from help. Provide selectable text if the clipboard or browser is unavailable.

## Non-goals

- No official VK API integration. `video.getLongPollServer` and `video.getComments` require the `video` access right, granted only in exceptional cases.
- No headless browser fallback. It would add Chromium to a single-binary, low-memory product.
- No new platform or chat-send support.

## Risks

- The threshold of ten consecutive unrecognized frames could fire during a protocol extension. It only adds a warning detail and is cleared by the next parsed chat message.
- Detail strings are English like the existing connector details; the surrounding admin labels stay localized.
