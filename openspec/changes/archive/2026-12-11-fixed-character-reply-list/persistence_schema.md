## Revision storage

Add a nullable JSON array to achievement_revisions in migration 35. Existing rows retain SQL NULL. The list is unique, nonempty and immutable per revision. Derive target from membership.
