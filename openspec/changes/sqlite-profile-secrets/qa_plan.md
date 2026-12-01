## Verification

Exercise fresh and upgraded profiles, interrupted import, corrupt input, unsupported future Goose version, unrelated settings updates, and character/image/command round trips. Check a copied profile in a separate directory. Check ready/missing/unbound states, explicit env selection, inaccessible desktop keyrings, overlong Windows entries, file rotation and endpoint changes. Inspect public API, logs, events, database and copied assets for test credentials.

Run Go, frontend, lint and Chromium checks. Native Windows, macOS and Linux unlocked/locked keyring checks require interactive desktop sessions; mocked tests are reported separately.

## Review evidence

- A server compiled from v0.6.2 created the reference profile. The new server upgraded it, preserved the original JSON and produced a pre-migration database backup. A v0.6.2 writer then changed a separate copy. Restarting the new server on the original retained both voices in order and the command binding.
- The Linux desktop executable built with Wails and WebKitGTK 4.1. The opt-in native bootstrap test passed against a temporary GNOME Keyring daemon on a private D-Bus session. It covers setting, replacing, reopening, profile isolation and deletion. The private default collection was also locked over D-Bus. A fresh profile opened successfully and credential reads reported unavailable without an unlock prompt. No personal keyring was used.
- Twenty Chromium scenarios exercised AI, OBS dock, media, settings, restart and explicit environment credential binding. Windows Credential Manager and macOS Keychain require native manual QA.
