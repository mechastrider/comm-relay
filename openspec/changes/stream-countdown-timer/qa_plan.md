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
