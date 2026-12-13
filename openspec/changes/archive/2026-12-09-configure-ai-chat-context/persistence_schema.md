## State Inventory

Local configuration stores dialogue and chat context preferences. The existing private AI audit stores selected context within job JSON and uses its current retention policy. The live chat buffer stays in memory.

## Migration / Downgrade / Backup / Export

Populate defaults when the fields are absent. Explicit zero counts persist. Content packs continue transferring operator-authored content and omit these profile preferences, chat messages and AI job audit records. The SQLite schema stays compatible.
