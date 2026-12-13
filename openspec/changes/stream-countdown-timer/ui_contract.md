# Desktop UI Contract

## Windows / Views / Entry Points

| Surface | User goal | Entry/navigation | Platform differences |
|---|---|---|---|
| Live and Audience | Set budget | Shared NewStream dialog below title | None |
| Global chrome | Adjust during show | Clock button | Wails and browser |
| /dock/messages | Stay in OBS | Pinned toolbar beside tabs outside tablist | Wrap controls on narrow docks |

## Menus / Tray / Commands / Shortcuts

No native changes. Keep the clock action reachable with digits hidden when off.

## View / Flow: Stream timer

### Layout and Components

Use existing Dialog, Field and Button styling. Keep the dock clock distinct from leaderboard visibility controls. Use tabular digits, no layout shift, a scrollable panel and visible actions.

### Data / Forms / Actions

Hide duration while unchecked. Offer repeatable ±5 steps and numeric minutes rounded to the nearest five (ties up). Show normalized value and local finish before saving. Reject empty or nonpositive input. Show next-day date where relevant.

On activation show start, elapsed, base duration, added minutes, finish and signed balance. Offer Start when off or +5/+15/+30, Edit total and Disable when running. Explain that editing clears extensions.

### States and Recovery

| State | Required behavior |
|---|---|
| Loading or saving | Keep title edits, block duplicate actions |
| Disabled | Show start action and saved duration in panel |
| Error or denied | Preserve draft, explain failure and offer reload |
| Offline | Mark estimated reading, block writes |
| Recovered | Refresh authoritative balance and confirm changes inline |

## Accessibility / Keyboard / Focus

Name icon buttons, support Enter, Space and Escape, restore trigger focus and announce action outcomes once. Use role timer with live announcements off, explicit overtime wording and urgency text on focus.

## Scaling / Theme / Localization / Reduced Motion

Provide Russian and English strings, contrast-safe theme colors and static emphasis without flashing. Verify zoom and narrow widths.

## Explicit Non-Goals

No audio, interruption dialog or audience surface.
