## Decisions

Gate the HTTP source and page at startup. Publish ChatMessageReceived with platform simulator and a fresh per-message ID. Existing subscribers own commands, activity, moderation, history and OBS delivery. Real connectors and platform emoji refresh workers are omitted. This exercises the same binary without falsifying provider protocol coverage.

Use the parent profile's port on loopback. Hold the profile lock while simulating. Refresh only public settings and operator catalogs from read-only SQLite plus referenced media at startup. Keep viewer activity, logs, credentials and session outcomes in the child profile. No portable pack changes. Readiness checks the instance ID before opening the browser.

Serialize the simulator reset with viewer ingestion. Drop older queued lines for the affected actors. Reject an unconfirmed, ambiguous or unknown scope before mutation. Commit a single SQLite transaction, then clear the affected recent messages, publish removals and rankings, and release the contract display on a full reset. The simulator page owns these test actions outside live operator workflows.

## Alternatives

An additional build would require another artifact matrix. An emulated upstream server would be useful for protocol debugging, but adds no coverage for the requested operator workflow.
