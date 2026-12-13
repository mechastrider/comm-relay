## Platform Matrix
Run Chromium against the shell and build the Windows executable.
## Behavior and UI Scenarios
Check caption, keyboard, resize margins, toggle state and close with the framed admin. Check fallback without host activation.
## Packaged-App Smoke
Use an isolated Windows profile to check drag, edge resize, snap, minimize, restore, close and reopen. Check unsaved edits before release.

## Evidence and Explicit Skips
Chromium exercised 1100 × 760 and 800 × 600 with the real admin, mocked native calls and checks for edge hit testing. An isolated Windows diagnostic build drove the actual caption handlers through two launches. Native state confirmed minimize, toggle, close and maximized reopen with normal bounds restored. Physical pointer drag, edge resizing and Windows Snap behavior remain manual checks. Draft protection is covered by the existing Wails package tests.
