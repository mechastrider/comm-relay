# Platform Contract
## Supported Matrix
Existing supported browser and Windows Wails environments retain the same local HTTP boundary. Local audio uses browser controls after an explicit play gesture.
## OS Integration
Existing image picker/upload unchanged. Preview uses request cancellation and an overall deadline; it writes no files. Navigation releases audio blob URLs. Native permissions are unchanged.
## Security / Privacy / Trust Boundary
Saved server configuration supplies credentials; input and output remain bounded and independently verified. Audio is returned only to the requester; no overlay/WebSocket publication.
## Not applicable areas
Clipboard, notifications, tray/menu, protocol associations, single instance, child processes, install/update and native sleep/wake hooks are unchanged. No new native API, OS permission or persisted preview recovery.
