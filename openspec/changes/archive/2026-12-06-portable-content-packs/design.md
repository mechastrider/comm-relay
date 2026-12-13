## Decisions

Use one JSON document per stable section/ID under a versioned YAML manifest. Separate documents allow independent edits and preserve unrelated files and formatting. Resolve media to validated content-addressed files. Store common fingerprints beside the profile. Apply definitions through catalog operations, preserving revision and reconciliation semantics. No marker in the repository grants permission to delete records.

## Compatibility

Stage v1 input into an isolated temporary profile. The v1 export-characters action remains available to existing Taskfiles. User-selected host settings consist of host identity, reactions and stream context.
