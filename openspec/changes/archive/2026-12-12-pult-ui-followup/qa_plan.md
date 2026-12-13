## Checks
Run desktop and narrow Playwright flows for selection, filtering, card hit areas, dictionary insertion and keyboard navigation. Test bridge isolation and native close veto. Exercise dirty close, cancel and confirm against an isolated Wails profile. Run frontend gates and validate specs.

## Verification
- Inspected Chromium captures of award history and provider pickers, dictionary rows and the expanded article at 1240 and 390 CSS pixels. Verified focus after two consecutive insertions starting with a filtered 35-article dictionary. Clicked beside the host reaction move buttons after reordering.
- Verified that the icon-only message visibility control preserves immediate ArrowDown selection in both admin and OBS dock. Windows Playwright runs exclude pixel comparisons against Linux baselines.
- The real Wails shell ran with isolated profile, WebView data and single-instance ID. Stay retained the reaction draft for saving. A second edit followed by explicit discard closed normally. Checked the Russian exit action, safe initial focus and the English dialog. The browser bridge fixture checked Escape, focus return and repeated requests.
- TypeScript, ESLint, 216 Node tests, 51 Vitest tests, Vite, Wails package tests and Go lint on changed Wails lines passed. Unfiltered lint still reports existing startup dialog return values, connector receives and formatting in a local helper.
