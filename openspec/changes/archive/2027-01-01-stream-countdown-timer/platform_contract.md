# Platform Contract

## Supported Matrix

| OS/version | Architecture | Required behavior / exception |
|---|---|---|
| Windows 11 | amd64 | WebView2 and OBS agree |
| macOS | universal | WebKit and OBS agree |
| Linux | amd64 | WebKitGTK and OBS agree |

## OS Integration

| Area | Contract | Permissions/sandbox | Failure/recovery |
|---|---|---|---|
| Filesystem | Existing profile DB | Existing access | Roll back failed writes |
| IPC | Loopback HTTP and WS | Existing rules | Read snapshot after reconnect |
| Sleep/wake/shutdown | Wall time includes sleep | No wake lock | Recompute on resume and restart |

## Security / Privacy / Trust Boundary

No new permissions or outbound data. Use the same validation for desktop, browser and dock. Keep credentials out of diagnostics.

## Not applicable areas

Native dialogs, clipboard, notifications, tray, shortcuts, menus, protocol and file associations, single instance, deep open and child processes are unchanged because the feature runs in existing views.
