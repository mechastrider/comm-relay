## Context
The top-level Wails page hosts the admin in a cross-origin frame.
## Decisions
Use Windows frameless mode with Wails decorations. Keep controls outside the frame so admin navigation and dialogs cannot replace them. Keep the outer six pixels reachable by the Wails resize handler. Query native zoom state after resize.
## Risks / Trade-offs
Windows may omit the Snap Layouts hover flyout for an HTML maximize button. Test keyboard snapping separately. Retain native captions on Linux and macOS.
## Rollback
Revert the shell change without profile migration.
