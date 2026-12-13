# Persistence

Migration 34 widens the revision metric and subject constraints, preserves prior revisions, session references and unlocks, and adds optional icon storage. Reply facts retain platform/message identity, viewer and character. They contain no dialogue text. Each committed source counts once even after audit pruning. The profile transaction also records unlocks. Viewer merges reassign facts and reconcile silently.

Profile upgrades use the existing pre-migration backup. An older binary requires the prior schema. Downgrading with character rules present would lose their meaning and the legacy constraint rejects that conversion.
