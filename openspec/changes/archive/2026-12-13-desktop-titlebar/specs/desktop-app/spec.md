## ADDED Requirements

### Requirement: Windows desktop caption

The Windows desktop shell SHALL provide a branded draggable title bar above the admin with keyboard-accessible minimize, maximize or restore, and close controls. Other platforms SHALL retain their native frames.

#### Scenario: Manage the Windows window
- **WHEN** an operator double-clicks the caption or activates its maximize control
- **THEN** the window toggles between normal and maximized and the control reflects the native state
- **AND** the normal window supports edge resizing

#### Scenario: Close from the caption
- **WHEN** an operator closes the window with pending edits
- **THEN** the existing discard confirmation protects the draft before normal shutdown and placement saving
