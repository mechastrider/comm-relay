## Decisions

Keep the five selectable theme IDs stable. Preserve an archived selection for existing presets and duplicates. A newly created preset starts with Default if the source preset uses the archived theme. Pack data needs no migration because identifiers and serialized fields stay intact.

Render the contact action outside the radio group. Both entry points reuse the same copy, contact buttons and error handling. Open GitHub Issues via the existing browser-opening endpoint using an exact allowed URL.

Center the About heading and panel on a shared maximum width of 50rem. Let contact buttons wrap with available space.

## Verification

Exercise keyboard selection, modal focus recovery, old presets, wide and compact layouts and both contact destinations. This configuration and support workflow introduces no live operator decision.
