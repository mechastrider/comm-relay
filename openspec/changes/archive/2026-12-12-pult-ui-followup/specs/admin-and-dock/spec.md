## MODIFIED Requirements

### Requirement: Pult draft boundaries
Commands, awards, characters, host reactions, viewer identity edits, progression, editable Settings leaves and individual dictionaries with their articles SHALL guard unsaved input. Settings SHALL offer a searchable hierarchy. Saving a leaf MUST preserve unrelated settings, including other platforms and the other provider. Navigation MUST NOT implicitly submit a draft. Explicit cancellation with unsaved edits SHALL require confirmation.

#### Scenario: Change selection or leave with a draft
- **WHEN** a different record, dictionary, settings page or route would replace a changed draft
- **THEN** the operator can stay, discard and continue, or save and continue
- **AND** failure keeps the draft on screen with actionable feedback and permits retry

#### Scenario: Close with unsaved edits
- **WHEN** the operator attempts to reload or close during editing
- **THEN** the browser requests its native unload warning where supported and the desktop shell displays a localized Pult confirmation on window close
- **AND** the desktop bridge receives only pending state and the decision, never draft content
- **AND** Stay or Escape retains the draft and only explicit discard resumes close

#### Scenario: Removing content from a dictionary
- **WHEN** the operator confirms removal of a dictionary or an article
- **THEN** the removal is staged until Save and the operator can still cancel the draft

#### Scenario: Clearing AI history
- **WHEN** the operator chooses to clear completed entries
- **THEN** cancellation makes no request and explicit confirmation clears only completed history

#### Scenario: Leave Studio with an unpublished draft
- **WHEN** an operator changes workspace while an appearance draft is pending
- **THEN** they can stay, explicitly discard, or publish and leave after success
- **AND** changing surfaces within Studio keeps the same unpublished draft without activating a preset

## ADDED Requirements

### Requirement: Pult suggestions and catalog hit areas
The admin SHALL render viewer and speech model suggestions in the application theme. Standard single-select menus SHALL use the same palette where customizable native pickers are supported. The icon-only message visibility filter SHALL retain immediate keyboard selection as in OBS. Host reaction rows SHALL select anywhere outside reorder controls. Dictionary rows SHALL use catalog styling and display name, count and state.

#### Scenario: Choose a suggestion
- **WHEN** the operator types in the award history viewer field or speech model field
- **THEN** matching suggestions can be selected by pointer or arrows and Enter, or dismissed with Escape without losing input
- **AND** a custom model is still accepted

#### Scenario: Choose a reaction
- **WHEN** the operator clicks the space next to the move buttons
- **THEN** the row opens through the usual draft guard and no reorder occurs

#### Scenario: Append to a filtered dictionary
- **WHEN** the operator adds an article
- **THEN** search clears and the appended article is expanded with its title visible and focused without changing existing article order
