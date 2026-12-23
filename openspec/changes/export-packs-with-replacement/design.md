## Decisions
Reuse replace_existing and the existing explicit source decision, snapshot, comparison and token. Preserve existing implicit dependencies in replacement mode, allowing explicit resolution. Never delete records with no source. Keep invalid files and legacy packs protected. Use the import checkbox layout and reset on open. The CLI uses --replace-existing with optional --dry-run.

## Risks
An unintended bulk overwrite is mitigated by default-off state and review before applying in Settings. Git commits and unrelated files stay under operator control.
