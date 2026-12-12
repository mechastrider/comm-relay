## Supported Matrix
Existing browser admin and desktop webview, with Windows as the primary desktop target.

## OS Integration
Use the Wails window-close hook for a localized Yes/No question, default No. On prompt failure keep the window open. The browser uses beforeunload. In-app transitions support save, discard or stay.

## Security / Privacy / Trust Boundary
The wrapper validates the local frame source and exact origin, then forwards two booleans via DesktopAPI.SetDraftPending. No text from the editor enters the dialog or logs.

## Not applicable areas
No new global shortcuts, tray behavior, protocol handler, filesystem access, elevation or background service.
