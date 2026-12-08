## Decisions

Gate the HTTP source and page at startup. Publish ChatMessageReceived with platform simulator and a fresh per-message ID. Existing subscribers own commands, activity, moderation, history and OBS delivery. Real connectors and platform emoji refresh workers are omitted. This exercises the same binary without falsifying provider protocol coverage.

Use port 17879 so the live server and Vite can coexist. Put profile locking, SQLite, logs, media and desktop credential namespace under the selected profile's chat-simulator child. A separate Wails instance identifier lets the simulator coexist with the operator's regular window. Startup readiness checks the instance ID before opening the browser.

## Alternatives

An additional build would require another artifact matrix. An emulated upstream server would be useful for protocol debugging, but adds no coverage for the requested operator workflow.
