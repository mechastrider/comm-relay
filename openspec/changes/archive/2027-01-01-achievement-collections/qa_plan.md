# QA Plan
Use temporary Linux profiles for nested AI and command events, replay, restart, merge, validation and round trips. Check API secrecy and browser create/edit at desktop and narrow widths. Run Go tests and lint, frontend checks and strict OpenSpec validation. Windows and packaged smoke require a release environment.

## Evidence and explicit skips
- Linux temporary SQLite profiles passed the full Go suite and focused collection tests. Reopening v41 and migrating v40 → v41 → v40 → v41 preserved legacy AI revisions and unlock snapshots.
- The synthetic pack exercised recursive selection, external diagnostics, validation, dry-run, transfer and re-export into a fresh profile. Invalid imports rolled back connected definitions. Both final triggers, replay, cooldown, merge, previous revisions and delayed backfill have regression coverage.
- The HTTP and WebSocket tests check hidden metadata, a single three-unlock frame and cooldown rejection.
- Typecheck, ESLint, 56 unit tests, Vite build and 17 Chromium progression scenarios passed. The extended collection case checked viewer detail, desktop at 1440 px, keyboard focus, narrow editing and cycle recovery at 390 px.
- Go lint used v2.16.0. Strict change and content-packs validation passed. The canonical viewer-progression spec passes ordinary validation and has four existing long-requirement warnings under strict mode.
- No Windows packaged smoke, OBS session or real operator data was used. No new live decision, audio path or native integration was added.
