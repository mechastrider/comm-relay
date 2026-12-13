## State Inventory
Browser preferences for sidebar and split positions. Session-only navigation, searches, scroll and selection. In-memory drafts and native pending status.

## Changed Structures / Formats
commRelay.split.<screen> stores a fractional list width. The existing commRelay.sidebarState remains compatible.

## Atomicity / Concurrency / Locking
Independent last-write-wins preferences. Compose settings writes from the latest configuration and check dictionary catalog conflicts.

## Encryption / Secret Storage / Privacy
Never persist form inputs, identifiers or search terms as new preferences.

## Migration / Downgrade / Backup / Export
No database or config schema change. Preferences belong to this client and are excluded from Git content packs and profile export. Existing portable content stays unchanged.

## Corruption Recovery / Cleanup / Uninstall
Invalid or unavailable storage falls back to default proportions. Clearing site preferences removes the saved split.

## Verification
Adjust and reset widths, return through history and save a single leaf without replacing its siblings.
