## MODIFIED Requirements

### Requirement: Studio layout is preview-first
By default on wide desktop viewports Studio SHALL give the preview pane more horizontal space than the surface list or the inspector. Preview chrome that is always visible MUST be limited to Replay, the primary Follow-active copy action, and a compact overflow for preview size, backdrop, sample versus live chat, and pinned URL. Labels and overflow MUST sit outside the preview iframe so they never cover program output.

#### Scenario: Wide Studio
- **WHEN** the viewport is at least 1024 CSS pixels wide and Studio is active with the default split
- **THEN** the preview pane is the widest of the three Studio regions
- **AND** Replay and Follow-active copy remain reachable without opening Advanced

#### Scenario: Compact Studio
- **WHEN** the viewport is narrower than the Studio three-column breakpoint
- **THEN** surface list, preview, and inspector stack in that order as one document flow
- **AND** primary copy and Publish remain reachable without horizontal page scrolling
- **AND** a sticky compact action bar keeps draft state, Use on stream when applicable, and Publish reachable without covering the last field

#### Scenario: Short Studio window
- **WHEN** Studio height is too small for preview plus inspector content
- **THEN** the inspector body scrolls while the Studio heading, dirty status, and Publish remain reachable
- **AND** the last Advanced field and its hint are reachable without being covered by the footer or Publish

### Requirement: Studio panels share one visual grid
The surface rail, preview, and inspector SHALL align to the same top edge and SHALL use one spacing rhythm for panel padding, internal section gaps, and control groups. Peer panels MUST use consistent border, radius, and surface treatment so the workspace reads as one editor rather than unrelated cards. On wide screens the inspector MAY grow beyond its base width with a wider preview by default and a user-adjustable boundary. Preview overflow and Advanced SHALL provide clear spacing between adjacent fields and group boundaries.

#### Scenario: Compare wide panel geometry
- **WHEN** Studio is viewed at a wide desktop size
- **THEN** the three primary panel shells start and end on common grid lines where their content permits
- **AND** headings and first controls use matching insets

#### Scenario: Align All-settings preview chrome
- **WHEN** Studio is in All settings at a wide desktop size
- **THEN** Replay, the selectable Follow-active URL, its copy action, and preview overflow share one control height and top baseline
- **AND** the URL retains a localized accessible name without requiring a visible Follow-active caption

#### Scenario: Dirty prompt fits the viewport
- **WHEN** a localized dirty-navigation prompt opens in a narrow window
- **THEN** its frame and both actions remain within the viewport without horizontal page scroll
- **AND** long action labels wrap or the actions stack rather than overflowing

### Requirement: Pult editing surfaces
Command and award catalogs, progression, reactions, dictionaries, AI history, approvals, session archive and Settings SHALL use a resizable left list and right editor from 660 CSS pixels of available workspace width. Each SHALL store its own bounded split preference locally. The action footer MUST stay reachable while form contents scroll.

#### Scenario: Consistent editor hierarchy
- **WHEN** a Pult editor renders
- **THEN** Pult labels and navigation use mixed case at 13px, values 14px, hints and ordinary actions 12px. Uppercase display headings SHALL use 18px for workspaces and 13px for groups. Amber SHALL mark selection and primary actions. Success, errors and keyboard focus MUST be distinguishable without relying solely on color.

#### Scenario: Resize independently
- **WHEN** an operator drags a divider or uses Left and Right while it has keyboard focus
- **THEN** the two sides remain usable and other screens keep their own proportions
- **AND** double-click or Enter resets this screen's split

#### Scenario: Narrow an editor during input
- **WHEN** less than 660 pixels remain for the pair
- **THEN** the edited draft stays visible with a path back to the list
- **AND** returning restores the list context and widening restores the preferred split

#### Scenario: Workspace tabs run out of room
- **WHEN** workspace tabs exceed the available width
- **THEN** the selected tab stays visible and a localized More control offers remaining destinations

#### Scenario: Workspace-specific layouts
- **WHEN** an operator resizes the viewer inspector or Studio preview on desktop
- **THEN** the adjacent panels share a keyboard and pointer divider with independent preferences
- **AND** compact viewer rows become cards, the compact detail replaces the list with a return action, and Studio keeps its compact stacked layout

#### Scenario: Feedback for successful copy actions
- **WHEN** a version or source address is copied from the workspace
- **THEN** a dismissible localized notice appears without taking focus and expires after four seconds of inactivity
- **AND** hovering or focusing pauses dismissal, duplicates merge and at most three notices remain visible
