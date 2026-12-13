## Local state

Back up an existing simulator database before its first catalog refresh. Track completion in store_bootstrap.

Refresh public settings, catalogs and referenced media on launch from the locked ordinary profile. The simulator owns its SQLite database, media copies and credentials in chat-simulator. Test catalog edits are temporary. Viewer identities, session history, XP, unlocks and contract outcomes persist only in the child profile. Recent dock lines are in memory. No pack format or database schema change.
