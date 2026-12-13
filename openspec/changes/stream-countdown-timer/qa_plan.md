# QA Plan

## Platform Matrix

| OS/version | Architecture | Theme/scaling/input | Required |
|---|---|---|---|
| Windows 11 | amd64 | Dark, 100/150%, keyboard and mouse | Yes |
| macOS | universal | Retina, keyboard and pointer | Yes |
| Linux | amd64 | Default theme, 125%, keyboard | Yes |

## Behavior and UI Scenarios

| Spec/UI/platform ref | Steps/check | Expected | P0/P1 |
|---|---|---|---|
| Timer | Start enabled, extend, trigger next stats day twice | One fresh base budget, no extra minutes | P0 |
| HTTP | Send empty, title-only, invalid and stale requests | Compatible success or 400/409 with no partial writes | P0 |
| Admin | Cancel draft then confirm from Live and Audience separately | Title suggestion preserved, defaults change only on success | P0 |
| OBS | Scroll, switch tabs, start late, edit, extend, disable in actual dock | Pinned reading, full context, feedback and unchanged stats | P0 |
| Display | Test one second before, at and after each threshold and zero | Correct colors, no negative zero, no sound or viewer effect | P0 |
| Accessibility | Russian and English, 320px dock, keyboard, screen reader and zoom | Reachable actions, restored focus, no per-second speech | P1 |

## Filesystem / IPC / Permission / Lifecycle Scenarios

Race two extensions from one revision. Expect one success, one refresh and deliberate retry. Disconnect OBS, change timer elsewhere and reconnect. Verify correction after wake, event loss and process restart. Check no tick broadcasts.

## Persistence Migration / Corruption / Recovery

Use disposable pre-migration, fresh, mismatched and read-only profiles. Verify safe defaults, visible failure, preserved session and unchanged preferences on failed commit.

## Install / Upgrade / Downgrade / Packaged-App Smoke

Follow distribution matrix. Validate embedded assets without dev server and reopen the matching backup after rollback.

## Automated Commands / Manual Setup / Fixtures

Run verification commands in tasks.md. Use injected clocks and isolated profiles. Connect OBS to /dock/messages and compare with admin and transparent /overlay.

## Evidence and Explicit Skips

Record OS, build, OBS version, screenshots, command outcomes and untested environments. Skip native notifications and audio playback tests because the reminder is visual only.

## Implementation evidence

- The SQLite 38 upgrade fixture verifies the previous session and pre-migration backup. An injected insert failure rolls back the entire transition. Store tests cover simultaneous extensions, reopening, automatic rollover and simulator reset.
- The API suite covers legacy starts, invalid durations, live edits, stale revisions and WebSocket drops. Targeted Go race tests passed.
- Playwright exercised the embedded server in Chromium, Firefox and WebKit, including restart, disabled setup, remembered duration, late start, synchronized color and dock extension. Chromium also exercised conflicting edits.
- Compared the Live header and New stream dialog at 1260 and 375 pixels with existing history, diagnostics and title controls. Checked the messages dock at 280, 320 and 525 pixels alongside the leaderboard. Reduced narrow toolbar spacing after the first pass.
- Built the Linux amd64 production Wails binary with WebKitGTK 4.1 and ran it on an isolated profile in Xvfb. Confirmed the live 15-minute start appeared in orange in the desktop header.
- Upgraded a Linux server profile created by dev commit `4e247ee`. Verified preserved session, default-off state and 75-minute timer restoration on restart. The previous binary recovered the original session from the automatic pre-migration SQLite backup in a separate directory.
- All 284 local Playwright cases passed across Chromium, Firefox and WebKit. All 40 surface tests and 55 unit tests passed. [CI for the implementation](https://github.com/mechastrider/comm-relay/actions/runs/49103829495) passed full Go race tests, lint, browser regression and Windows desktop pack CLI.
- Native OBS, Windows and macOS desktop UI, and packaged archive installation and rollback across the release matrix remain unverified. The Linux smoke check used the built binary directly.
