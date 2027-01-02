# Admin Design System

## Purpose

Define the reusable visual, interaction, accessibility, and responsive foundation for the CommRelay operator console.

## Requirements

### Requirement: Admin product wordmark follows the shared brand style
The admin shell header, About identity, and application error heading SHALL display the text Comm-Relay in bold uppercase monospace styling, with Comm and the hyphen off-white and Relay orange, without a glow.

#### Scenario: Operator sees the product identity
- **WHEN** the operator views the shell header, About identity, or application error heading
- **THEN** the wordmark reads COMM-RELAY with an off-white first part and hyphen and orange second part
- **AND** the wordmark remains on one line at supported viewport sizes

### Requirement: Admin styling uses a layered token system
The admin console SHALL define primitive, semantic, and component token layers for color, typography, spacing, radius, shadow, motion, density, and interaction state. Reusable components and workspace layouts MUST consume semantic or component tokens instead of introducing independent hard-coded palettes.

#### Scenario: Component state styling
- **WHEN** a button, field, tab, table row, badge, or notice renders a default, hover, focus, disabled, loading, success, warning, or error state
- **THEN** its foreground, background, border, and focus treatment resolve through shared semantic or component tokens

#### Scenario: Reduced motion
- **WHEN** the operating system requests reduced motion
- **THEN** nonessential transitions and animations are removed without hiding state changes

### Requirement: Shared controls are keyboard and screen-reader accessible
Navigation, tabs, dialogs, forms, menus, tables, notifications, and icon controls SHALL expose appropriate names, roles, states, and keyboard behavior. Every interactive control MUST have a visible focus indicator and every icon-only control MUST have an accessible name and hover tooltip.

#### Scenario: Keyboard workspace navigation
- **WHEN** a keyboard user tabs through the shell and activates a workspace destination
- **THEN** focus is visible, the workspace changes, and focus moves to or is programmatically associated with its heading

#### Scenario: Dialog keyboard behavior
- **WHEN** a modal dialog opens and the user presses Escape
- **THEN** the dialog closes when dismissal is allowed and focus returns to the control that opened it

#### Scenario: Async feedback
- **WHEN** a save, publish, copy, or hot action succeeds or fails
- **THEN** the result is announced through an appropriate live region without relying only on color

### Requirement: Layout adapts without overlapping or clipping controls
The admin shell SHALL support wide desktop, compact desktop/Wails, and narrow browser layouts. Fixed-format controls MUST retain stable dimensions, text MUST wrap or truncate with an accessible full label, and constrained panels MUST scroll their body while keeping required headers and actions reachable.

#### Scenario: Wide desktop
- **WHEN** the viewport is at least 1024 CSS pixels wide
- **THEN** persistent navigation and the active workspace fit without covering each other, and an available inspector may appear beside primary content

#### Scenario: Narrow browser
- **WHEN** the viewport is 480 CSS pixels wide or less
- **THEN** primary navigation is reachable without horizontal page scrolling and workspace content follows one coherent document flow

#### Scenario: Short desktop window
- **WHEN** the available height is too small for a dialog or split-pane body
- **THEN** the body scrolls while its title and required confirmation actions remain reachable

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

### Requirement: Loading, empty, error, and stale states preserve workspace context
Every data-backed workspace region SHALL distinguish loading, empty, recoverable error, and populated states without replacing the entire console. Failed independent resources MUST expose retry where recovery is possible.

#### Scenario: Leaderboard request fails
- **WHEN** leaderboard loading fails while recent messages are available
- **THEN** Live continues showing messages and the leaderboard region shows a scoped error with retry

#### Scenario: Refresh retains prior data
- **WHEN** a populated region refreshes in the background
- **THEN** its prior data remains visible with a nonblocking updating state until replacement data arrives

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

### Requirement: Theme picking is visual
The essential theme control SHALL present each selectable overlay theme as a labeled visual choice, not as the only appearance of a long unlabeled list of engineering names. Each choice MUST expose the theme's accessible name. Selecting a theme MUST update the draft preview.

#### Scenario: Choose cockpit popups
- **WHEN** the operator activates the MW5 Mercs theme choice
- **THEN** the Studio preview uses theme `cockpit_popups` in the draft
- **AND** the choice is identifiable by accessible name as well as appearance

#### Scenario: Read theme choices at compact width
- **WHEN** the Studio inspector is compact or viewed at 200% zoom
- **THEN** theme cards retain a readable label of at least the interface caption size, a visible selected mark, and a usable touch target

#### Scenario: Preserve an archived theme
- **WHEN** a preset already uses `cockpit_panel`
- **THEN** Studio identifies the current choice as archived and retains its rendering
- **AND** other presets can select Default, Text only, MW5 Mercs, G-Rebels or Polar Night

#### Scenario: Discuss a custom theme
- **WHEN** the operator opens the separate contact action in the theme grid
- **THEN** a dismissible dialog offers Telegram and GitHub Issues and describes channel-specific themes and builds
- **AND** closing it returns focus to the action and preserves the draft and preview

### Requirement: Progressive disclosure does not hide required names
Collapsed Advanced, preview overflow, and Add to OBS triggers MUST have visible text or an accessible name plus hover/focus tooltip when icon-only. Opening a disclosure MUST not trap focus or clip the newly revealed fields.

#### Scenario: Open Advanced with keyboard
- **WHEN** a keyboard user opens Advanced
- **THEN** focus is visible on the disclosure control or the first revealed field
- **AND** the operator can reach every revealed field and return to Publish

### Requirement: Studio communicates preview and surface state
The surface selector selected state SHALL combine at least two of background, edge marker, icon treatment, label weight, or explicit mark so it is not color-only. Surface controls SHALL use localized accessible names and SHALL support directional keyboard movement as a group. The preview SHALL expose loading and failed states outside the iframe.

#### Scenario: Preview feedback
- **WHEN** Studio loads the selected surface
- **THEN** Failure SHALL offer Retry without discarding or publishing the draft.
- **AND** Essentials SHALL show a compact copy action instead of requiring the raw URL; All settings SHALL keep the selectable raw and pinned URLs.

#### Scenario: Preview fails and retries
- **WHEN** the selected surface preview does not load within the client timeout or emits an error
- **THEN** Studio shows a localized failed state and Retry control
- **AND** retry reloads the same surface with the same unpublished draft

### Requirement: Studio panels share one visual grid
The surface rail, preview, and inspector SHALL align to the same top edge and SHALL use one spacing rhythm for panel padding, internal section gaps, and control groups. Peer panels MUST use consistent border, radius, and surface treatment so the workspace reads as one editor rather than unrelated cards.

#### Scenario: Panel alignment
- **WHEN** Studio arranges the preview and side panels
- **THEN** On wide screens the inspector MAY grow beyond its base width with a wider preview by default and a user-adjustable boundary.
- **AND** Preview overflow and Advanced SHALL provide clear spacing between adjacent fields and group boundaries.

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

### Requirement: Surface rail collapse has purposeful motion
Collapsing or expanding the wide surface rail SHALL animate the label and panel transition within 150–300 milliseconds without blocking input. Motion MUST NOT be the only indication of state, MUST avoid content flashing, and MUST be disabled when `prefers-reduced-motion: reduce` is active. Compact horizontal navigation MUST NOT inherit the wide collapse animation.

#### Scenario: Reduced motion rail toggle
- **WHEN** the operator requests reduced motion and toggles the wide rail
- **THEN** the rail reaches the same expanded or collapsed state without an animated transition

### Requirement: Familiar contextual actions use the shared icon control

Context-bound copy, refresh, replay, and preset-management actions SHOULD use the shared icon-only control with the existing inline SVG visual language. Every icon-only action MUST have a localized accessible name, a localized hover/focus tooltip, a visible keyboard focus state, and a pointer target consistent with peer controls.

#### Scenario: Copy action beside an overlay URL
- **WHEN** the URL and action context are visible together
- **THEN** the action is represented by the standard copy icon
- **AND** keyboard and assistive-technology users can identify and invoke it

#### Scenario: Action reports progress or success
- **WHEN** an icon action is loading or has completed
- **THEN** its control identity remains stable
- **AND** status is communicated with accessible text rather than only an icon change

#### Scenario: Manage the selected preset
- **WHEN** Studio shows the preset selector
- **THEN** create, rename, duplicate, and delete are visible as a compact adjacent group of familiar icon controls
- **AND** the controls do not move into a text overflow menu because of the current preset count
- **AND** delete has distinct destructive styling, is disabled when deletion is unavailable, and still requires confirmation

### Requirement: Shared action buttons have physical depth

Shared text and icon action buttons MUST appear raised at rest and on hover, MUST appear pressed while active, and MUST retain visible focus and disabled states. This physical treatment MUST remain legible in supported light and dark themes and MUST NOT be applied to tabs, navigation links, selects, or choice chips merely because they are interactive.

#### Scenario: Press a shared action button
- **WHEN** the operator presses a shared text or icon action button
- **THEN** its border, gradient, shadow, or position changes from raised to pressed without moving surrounding layout

#### Scenario: Button is unavailable
- **WHEN** a shared action button is disabled or busy
- **THEN** its raised styling is subdued and it cannot be mistaken for an enabled control

### Requirement: Icons do not replace necessary action labels

Primary, uncommon, or contextually ambiguous actions MUST retain visible text; they MAY pair that text with an icon. Destructive actions MUST retain visible text unless they belong to the explicit preset-management group, where nearby context, destructive styling, a localized accessible name and tooltip, and a confirmation step make the icon-only action unambiguous.

#### Scenario: Run a test scenario
- **WHEN** Studio presents the primary scenario action
- **THEN** the action retains a visible localized label

#### Scenario: Destructive or workflow-specific action
- **WHEN** an action cannot be reliably inferred from a familiar icon and nearby context
- **THEN** its meaning is not conveyed by an icon alone

### Requirement: Audited compact and accessible controls
Admin controls SHALL retain readable labels and valid accessible names/roles across compact and desktop layouts. Small muted hint text SHALL meet WCAG AA contrast of 4.5:1 on its actual backgrounds.

#### Scenario: Collapsed Studio becomes compact
- **WHEN** a previously collapsed Studio rail is displayed at a compact width
- **THEN** the OBS setup label has positive width inside its button without overlap

#### Scenario: Screen reader encounters inspector and catalogs
- **WHEN** the operator opens a desktop viewer inspector, progression lists or named media preview
- **THEN** the nonmodal inspector has valid complementary semantics, both lists have heading-derived names, and preview names belong to semantic groups
- **AND** the progression list options can be reached with Arrow, Home and End keys

#### Scenario: Operator reads hints
- **WHEN** Settings, Studio, archive or greeting hints are rendered
- **THEN** their computed small-text contrast is at least 4.5:1

### Requirement: Admin action geometry is independent of emphasis
Ordinary admin action buttons SHALL use shared 38 CSS pixel minimum height, 12px text and consistent padding on desktop. Icon-only actions SHALL use the same height and square width. Narrow layouts SHALL provide at least 44px targets. Primary, secondary and destructive emphasis MUST NOT change geometry. Text labels may wrap when constrained rather than clip.

#### Scenario: Action sizing
- **WHEN** admin actions with different emphasis appear together
- **THEN** Navigation, inline template/duration chips, message-row actions and selectable cards are distinct control types, not priority-based size variants.
#### Scenario: Comparable actions across workspaces
- **WHEN** an operator visits catalogs, progression, settings, live toolbars, Studio or dialogs at desktop width
- **THEN** ordinary actions share geometry regardless of emphasis or workspace
- **AND** primary confirmation is amber, secondary actions neutral and destructive actions red
#### Scenario: Narrow translated actions
- **WHEN** the viewport is narrow and labels are Russian or English
- **THEN** actions provide at least 44px targets and remain reachable without clipped text

### Requirement: Catalog editors share semantic form sections
All React admin forms SHALL group related fields using shared neutral thin-border sections, spacing and heading typography. Commands SHALL show action-specific groups only when applicable. Native inputs SHALL declare their type.
#### Scenario: An optional checkbox group is visible
- **WHEN** a prerequisite selection reveals a list of options
- **THEN** the group uses FormSection or an equivalent shared treatment, including for long labels
- **AND** technical fieldsets that disable controls use explicit borderless styling
#### Scenario: Edit related catalog entries
- **WHEN** an operator switches between greetings, awards and commands
- **THEN** equivalent content, media and appearance groups use the same visual treatment
- **AND** field labels, IDs, validation associations, preview, save and dirty-navigation behavior remain intact

### Requirement: Admin visual primitives share semantic styling
Admin fields, labels, hints, panel headings, chips, checkbox and range controls SHALL use consistent semantic typography, palette, spacing and states. Workspace layout MAY vary by task. Ordinary action styling MUST remain consistent for upload-label and button elements.
#### Scenario: Native and template controls
- **WHEN** an operator edits media or inserts a template variable
- **THEN** the controls use the established palette in normal, hover, focus and disabled states without undeclared token fallbacks
#### Scenario: Loading and error recovery
- **WHEN** a form is busy, invalid, offline or retried
- **THEN** existing disabled, error, retry and focus behavior remains available with shared visual styling

#### Scenario: Read action tooltips
- **WHEN** an operator hovers or keyboard-focuses an action such as Recap or New stream
- **THEN** its tooltip uses content-based width bounded by the viewport rather than shrinking to the button width
- **AND** ordinary words wrap at natural boundaries; only overlong unbroken tokens may split to prevent overflow
- **AND** Live and Audience toolbar tooltips remain inside the viewport at desktop and narrow widths

#### Scenario: Studio hints cross panel boundaries
- **WHEN** an operator hovers or keyboard-focuses Studio preview options or preset actions
- **THEN** the complete tooltip remains visible without clipping by the preview or inspector columns
- **AND** the preview canvas remains clipped to its stage and the long inspector body remains scrollable

### Requirement: About presents channel customization
About SHALL center its heading and readable panel, place the copy action next to the version, and share localized customization guidance and contact actions with Studio.

#### Scenario: Open contact options
- **WHEN** the operator views About on a desktop or narrow screen
- **THEN** they can read the invitation and open the Telegram support chat or the project GitHub Issues page
- **AND** an opening failure is reported beside the contact controls

#### Scenario: Support project development
- **WHEN** the operator opens About
- **THEN** a separate project support section appears after customization and before the license
- **AND** its secondary action opens the author's DonationAlerts page in the system browser and reports opening failures locally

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

### Requirement: Credential help placement
Provider key help SHALL keep the hover and keyboard tooltip inside the visible scrolling panel whenever it fits on either side of the heading.

#### Scenario: Key near the top of a narrow panel
- **WHEN** the heading has insufficient space above and enough space below
- **THEN** the complete tooltip appears below the heading and inline help remains accessible
