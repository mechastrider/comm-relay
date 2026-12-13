## Decisions

Use the optional subject_ids array on character_reply_count. Sort stable IDs before persistence and revision comparison. Count distinct matching character IDs for one viewer using the existing reply fact index. Run the same query in viewer detail, live dispatch and reconciliation.

The active rule and character dependencies travel in Git backups. Reply facts, unlocks and historical revisions stay in the profile.
