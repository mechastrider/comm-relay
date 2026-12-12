## ADDED Requirements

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
