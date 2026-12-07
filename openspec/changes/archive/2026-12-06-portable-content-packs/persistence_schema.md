## Portable data

The schema v2 manifest identifies a pack. Each optional section owns one JSON document per ID; media filenames are SHA-256 digests with validated file extensions. Local pack-sync JSON records store profile and repository fingerprints for each common record, keyed by pack slug. Existing profiles start with no common version. Baselines and record files are atomically replaced. Deletion never propagates. No SQLite migration is required.
