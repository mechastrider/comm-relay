## MODIFIED Requirements

### Requirement: Supported themes are explicit
The overlay SHALL support themes `default`, `dashboard`, `cockpit_panel`, `cockpit_popups`, `polar_night`, and `g_rebels_popups`, and display modes `normal` and `compact`.

#### Scenario: Cockpit popups
- **WHEN** theme is `cockpit_popups`
- **THEN** messages render as separate HUD popups rather than a single shared panel

#### Scenario: Seasonal MW5 popup preset
- **WHEN** the operator selects `polar_night` in Studio
- **THEN** chat, leaderboard panels and chips, alerts and recap show blue, frosted MW5 chrome
- **AND** seasonal entry effects on chat and alerts finish once, respect reduced motion and leave empty sources clear
- **AND** visible rank badges use seasonal artwork for the existing emblem ID and retain their accessible title
- **AND** switching themes restores the selected theme's artwork without modifying levels, awards, viewer data or content packs

### Requirement: Overlay themes are the on-stream visual language
Registered overlay themes (`default`, `dashboard`, `cockpit_panel`, `cockpit_popups`, `polar_night`, `g_rebels_popups`) SHALL define the visual language for every on-stream Browser Source that honors `preset`, not only the chat queue. Chat `/overlay` SHALL keep its existing per-theme message layout (panel versus popups). Other surfaces MUST use the same theme tokens and chrome language and MUST NOT ship an unthemed one-off look.

#### Scenario: Chat theme still selects message layout
- **WHEN** `/overlay?preset=<id>` loads a preset whose theme is `cockpit_popups`
- **THEN** chat messages still render as separate HUD popups

#### Scenario: Same theme id on another surface
- **WHEN** a second on-stream page loads the same preset id
- **THEN** that page uses the same theme id and matching visual language rather than a hardcoded unrelated palette
