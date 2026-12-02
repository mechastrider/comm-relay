# Desktop UI Contract
## Windows / Views / Entry Points
Interactive → Characters opens the gallery in browser and Wails. Card activation opens details; Configure opens editing; Back returns to gallery after dirty confirmation. Existing outer navigation guards apply.
## Menus / Tray / Commands / Shortcuts
No native menu/tray changes. Tab/Enter/Space operate buttons and native disclosures.
## View / Flow: Characters
### Layout and Components
Reuse catalog panel, shared buttons/forms/dialogs and semantic theme tokens. Responsive portrait gallery; detail portrait beside content at desktop and stacked at narrow widths. Basics open; behavior, existing images and identifiers collapsed. Images open initially for a new character. Read summaries remain meaningful when closed.
### Data / Forms / Actions
Preserve all character/image fields and style metadata. Create, save, cancel, delete (with confirmation and binding constraints), uploads and explicit primary-image selection. Save/update is section scoped. Preview requires saved settings and paid confirmation; output shows text, artwork, local audio controls and moderation result. No auto-play.
### States and Recovery
Loading uses existing runtime state; empty gallery offers Add; search miss remains distinct. Busy disables mutation/navigation during save/upload. Failed save keeps draft, expands disclosures and focuses error. Preview errors allow explicit retry and settings navigation; cancellation aborts the HTTP request. No silent paid retry. Local playback failures retain the text and show recovery feedback.
## Accessibility / Keyboard / Focus
Named semantic buttons, native details, labels/errors, live status and visible keyboard focus. Return focus to selected card/back context. Save error focus cannot target closed disclosure contents. Delete and discard dialogs restore focus.
## Scaling / Theme / Localization / Reduced Motion
Russian and English strings; existing semantic dark theme; verify 1100×760 and 390×760. No light theme exists in the current admin token contract. Ordinary document scrolling, no fixed-height cards hiding controls. No required animation.
## Explicit Non-Goals
No production voice picker/catalog or live preview dispatch. OBS scenario: local previews create no dock review item; existing live review and cancellation remain unchanged.
