# Desktop App

## Purpose

Ships a Wails desktop window around the local server and installs a Linux desktop entry so the panel and menu show the CommRelay icon.

## Requirements

### Requirement: Desktop build embeds the local UI
The desktop binary SHALL start the same local HTTP/WebSocket runtime as the headless server and show the admin UI in a native webview. Config for desktop SHALL default to the user config directory rather than the current working directory.

#### Scenario: Desktop launch
- **WHEN** the operator starts the desktop binary
- **THEN** the local server becomes reachable and the window loads the admin console

### Requirement: Linux installs an XDG desktop entry on first launch
On Linux, first launch SHALL write `~/.local/share/applications/comm-relay.desktop` plus icon files under `~/.local/share/icons/hicolor/256x256/apps/` and `~/.local/share/pixmaps/`. `StartupWMClass` SHALL be `CommRelay` to match the GTK program name. The `.desktop` `Version` field SHALL remain the FreeDesktop spec version `1.0`, not the CommRelay release version.

#### Scenario: First Linux launch
- **WHEN** the desktop app starts on Linux without an existing entry
- **THEN** a `comm-relay.desktop` file and PNG icon are installed for the current user

### Requirement: Linux webview GPU policy stays explicit
When Linux Wails options are set (including icon), the desktop app SHALL keep `WebviewGpuPolicyNever` so Wails does not silently default GPU policy to Always.

#### Scenario: Linux options with icon
- **WHEN** the desktop app sets a non-nil Linux options struct
- **THEN** webview GPU policy remains Never

### Requirement: Compiled admin is self-contained
The shipped local application SHALL serve the complete admin without Node or a frontend development server. Native file-save behavior SHALL remain available in the desktop shell.

#### Scenario: Launch packaged runtime
- **WHEN** a built runtime starts without a frontend development server
- **THEN** the admin, its assets, and the OBS pages load from the local runtime

#### Scenario: Native save cancelled
- **WHEN** an operator cancels the native PNG save dialog
- **THEN** no browser download is triggered and cancellation is not reported as a successful save

### Requirement: Restore the desktop window on launch

The desktop shell SHALL store its normal window bounds and maximized state in the active SQLite profile on orderly close. At the next launch it SHALL restore the placement where the window system permits and keep the window reachable if the saved display is unavailable.

#### Scenario: Reopen a moved and resized window
- **WHEN** the operator moves and resizes the window, closes it, and opens the same profile again
- **THEN** the window returns to its saved normal bounds on the available display

#### Scenario: Close while maximized
- **WHEN** the operator closes a maximized window and reopens the profile
- **THEN** the window opens maximized and restoring down returns to its saved normal bounds

#### Scenario: First launch or changed displays
- **WHEN** there is no usable placement for this platform or the previous display was disconnected
- **THEN** the window opens on an available display

### Requirement: Windows desktop caption

The Windows desktop shell SHALL provide a branded draggable title bar above the admin with keyboard-accessible minimize, maximize or restore, and close controls. Other platforms SHALL retain their native frames.

#### Scenario: Manage the Windows window
- **WHEN** an operator double-clicks the caption or activates its maximize control
- **THEN** the window toggles between normal and maximized and the control reflects the native state
- **AND** the normal window supports edge resizing

#### Scenario: Close from the caption
- **WHEN** an operator closes the window with pending edits
- **THEN** the existing discard confirmation protects the draft before normal shutdown and placement saving
