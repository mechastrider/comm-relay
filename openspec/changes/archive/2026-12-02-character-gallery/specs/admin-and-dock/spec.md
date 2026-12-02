## ADDED Requirements

### Requirement: Character browsing is separate from editing
Interactive Characters SHALL open a searchable gallery with portrait, name, role, command bindings and missing-setup hints. Selecting a card SHALL open a read-only detail view with local preview and collapsible summaries. Editing SHALL be explicit, with basic fields initially open and behavior, image variants and technical identifiers disclosed separately. Existing fields, uploads, deletion constraints and section-scoped saves MUST remain available.

#### Scenario: Gallery spacing follows the scroll area
- **WHEN** the operator browses or filters the character gallery
- **THEN** the header, search and cards have equal side insets within the gallery's usable width whether the scrollbar is visible or hidden
- **AND** overflowing content remains scrollable

#### Scenario: Inspect and edit
- **WHEN** an operator selects a gallery card and chooses Configure
- **THEN** the selected character enters editing and the remaining characters remain unchanged
- **AND** saving returns to details while cancellation discards the draft only after a dirty confirmation

#### Scenario: Accessible recovery
- **WHEN** validation fails in a collapsed editor section
- **THEN** the section opens and an associated error or error summary receives focus
- **AND** keyboard navigation, focus return, narrow layout and reachable save actions are preserved

#### Scenario: Local preview and OBS isolation
- **WHEN** the operator confirms a paid test of a saved character
- **THEN** the detail shows loading, a verified reply or moderation result, selected artwork and locally playable audio, or an actionable error
- **AND** no live alert or review item appears in the existing OBS messages dock or overlay
- **AND** existing live review context and approve/reject/cancel recovery remain unchanged
