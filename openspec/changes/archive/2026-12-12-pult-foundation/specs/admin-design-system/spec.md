## MODIFIED Requirements

### Requirement: Desktop primary navigation supports a compact icon state
At widths of 1100 CSS pixels or more, every primary destination SHALL display a consistent icon and the navigation SHALL provide an operator-controlled expanded or compact state. The compact state MUST keep every destination identifiable, keyboard reachable, and visibly selected without changing its route or workspace behavior.

#### Scenario: Operator collapses the desktop sidebar
- **WHEN** the persistent left navigation is expanded and the operator activates its collapse control
- **THEN** the navigation contracts to an icon-only width, the active destination remains visually distinct, and the active workspace gains the released horizontal space
- **AND** every icon-only destination and the expansion control retain an accessible name, visible focus treatment, and localized hover tooltip

#### Scenario: Operator expands the desktop sidebar
- **WHEN** the persistent left navigation is compact and the operator activates its expansion control
- **THEN** the navigation restores the visible localized destination labels without changing the active workspace
- **AND** the control exposes the updated expanded state to assistive technology

#### Scenario: Desktop sidebar preference is restored
- **WHEN** the admin console is reopened in the same browser or desktop webview after the operator changed the sidebar state
- **THEN** the persistent left navigation restores that locally saved state before it becomes interactive
- **AND** storage unavailability or an invalid stored value falls back to the expanded state without blocking navigation

#### Scenario: Narrow navigation remains available
- **WHEN** the viewport is narrower than the persistent-sidebar breakpoint
- **THEN** an icon rail at 800–1099 CSS pixels or a menu drawer below 800 provides every destination without overwriting the wide-screen preference

### Requirement: Admin action geometry is independent of emphasis
Ordinary admin action buttons SHALL use shared 38 CSS pixel minimum height, 12px text and consistent padding on desktop. Icon-only actions SHALL use the same height and square width. Narrow layouts SHALL provide at least 44px targets. Primary, secondary and destructive emphasis MUST NOT change geometry. Text labels may wrap when constrained rather than clip. Navigation, inline template/duration chips, message-row actions and selectable cards are distinct control types, not priority-based size variants.
#### Scenario: Comparable actions across workspaces
- **WHEN** an operator visits catalogs, progression, settings, live toolbars, Studio or dialogs at desktop width
- **THEN** ordinary actions share geometry regardless of emphasis or workspace
- **AND** primary confirmation is amber, secondary actions neutral and destructive actions red
#### Scenario: Narrow translated actions
- **WHEN** the viewport is narrow and labels are Russian or English
- **THEN** actions provide at least 44px targets and remain reachable without clipped text

## ADDED Requirements

### Requirement: Pult editing surfaces
Command and award catalogs and Settings SHALL use a resizable left list and right editor from 660 CSS pixels of available workspace width. Each SHALL store its own bounded split preference locally. The action footer MUST stay reachable while form contents scroll.

#### Scenario: Consistent editor hierarchy
- **WHEN** a pilot editor renders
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
