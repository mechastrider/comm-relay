## Why

Show which shared speech limit blocked a viewer and let an operator recover an individual line while it is still in recent history.

## What Changes

The service SHALL expose the end time of a personal or global cooldown refusal. Live and the messages dock SHALL show the reason and countdown and keep the skipped status after expiry. Operators MAY submit a recent refused speech or addressed reply through POST /api/ai-messages/force. The service SHALL bypass only the cooldown checks and admit at most one job per source.

## Capabilities

- Modified: ai-messages
