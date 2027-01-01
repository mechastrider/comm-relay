# Desktop UI Contract
## Windows / Views / Entry Points
Scenes in admin navigation, live controls in messages dock.
## Menus / Tray / Commands / Shortcuts
No native shortcuts.
## View / Flow: Prepare and run
### Layout and Components
Follow Dictionaries in the Pult workspace. Use a searchable episode tree and a resizable detail pane with shared actions. At narrow widths, show the list or detail with Back. Separate script, participants and context into tabs. Show compact ordered cues and one cue editor. Keep the dock prompt and progress above wrapping live controls.
### Data / Forms / Actions
Edit episode roles, cast and cues. Save before generating. Listen from a cue row or the editor without locking the form. Show the stop action on the playing take. Remember the opt-in single-generation autoplay preference in local UI storage. Use icon buttons for previous step, pause or continue, next step and stop in local rehearsal. Keep focus when moving between cues, show localized tooltips on hover and keyboard focus, and preserve the paused state while seeking. Automatically release the editor on completion or error. Dock selects a scene and exposes current and next cue, waiting instructions, progress and discussion controls.
### States and Recovery
Show missing recordings, save errors and refused actions inline. Refresh live state after conflicts.
## Accessibility / Keyboard / Focus
Keyboard buttons, visible focus, status text and accessible field names.
## Scaling / Theme / Localization / Reduced Motion
Russian labels and shared theme. Stack at dock width.
## Explicit Non-Goals
No dedicated stage overlay.
