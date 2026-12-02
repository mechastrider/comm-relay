# Desktop UI Contract
## Windows / Views / Entry Points
Commands: built-in !m row in the prepared command catalog. Selecting it opens speech settings in the command editor. Queue and OBS dock: stop/resume with status and errors. Overlay: lifecycle rows. Alerts: viewer quote above named response with portrait.
## Menus / Tray / Commands / Shortcuts
No native menu/tray changes. Existing tab keyboard behavior retained.
## View / Flow: AI interaction
### Layout and Components
Reference: existing Interactive command catalog and queue service bar. Reuse Button, panel, field-error and locale catalogs. Both alert blocks remain visible, wrap long names/text, and retain existing media layouts.
### Data / Forms / Actions
No experimental toggle. Built-in command has readiness and settings navigation. Stop cancels current/pending AI output; resume validates setup.
### States and Recovery
Loading and request errors remain visible. Empty setup links to providers/characters. Pending public rows show no source text. Review uses existing operator controls. Rejection is amber, technical failure red, with textual labels. Public details exclude internal reasons.
## Accessibility / Keyboard / Focus
Use native controls, status/alert roles, keyboard focus and text alongside color. Stop/resume are available in existing OBS dock queue.
## Scaling / Theme / Localization / Reduced Motion
English/Russian parity, existing theme tokens, desktop 1100x760 and narrow 390px checks. OBS landscape/square/portrait/narrow banner checks; no new motion required.
## Explicit Non-Goals
No native chrome or theme redesign.
