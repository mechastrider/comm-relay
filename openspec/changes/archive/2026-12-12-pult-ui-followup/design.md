## Context
Native datalist popups and the system confirmation ignore Pult styles.

## Decisions
Use a shared editable combobox with a floating list and keyboard support. Stretch the existing reaction button while leaving reorder buttons independent. Keep article order and focus the new title after React commits. Veto a dirty native close immediately and use a private reply channel to ask the admin to render its shared dialog. Only an explicit discard can resume close.

## Risks
Nested scrollers may clip suggestions. Verify placement and long lists. Guard against duplicate close attempts and replies from other frames.
