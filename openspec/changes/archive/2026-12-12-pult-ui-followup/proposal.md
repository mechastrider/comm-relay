## Why
WebView2 renders unthemed suggestion menus and the desktop exit prompt. Reaction rows lose clicks near their move controls. Dictionary navigation uses system button fills and adding an article can leave its form off screen.

## What Changes
Use themed suggestions, whole reaction row targets, catalog rows for dictionaries, focus on insertion and an in-app close confirmation.

## Capabilities
### Modified Capabilities
- admin-and-dock: editing and draft protection in Pult.

## Impact
The admin and the embedded Wails bridge change together. No new HTTP endpoint, OBS decision or content format.
