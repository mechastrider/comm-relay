## Platform Matrix
Exercise Chromium with visible scrollbars at 1100x760, 800x600 and 390x844. Test keyboard and narrow return, discard and failed saves, queue decisions and reading position. Check Wails and OBS separately.

## Verification
- TypeScript, ESLint, 216 Node tests, 50 Vitest tests, Vite production build and 167 Chromium scenarios passed. Windows runs ignored snapshot comparisons against Linux imagery. Inspected rendered workspace captures in both languages and compared commands with reactions, viewer cards, progression and recap at desktop and compact sizes.
- Wails with an isolated data directory retained the reaction draft after cancelling a native close, accepted the explicit save and closed cleanly. The 64px sidebar had no scroll overflow and the same seven heading offsets at 1087px.
- An isolated portable OBS 33.0.3 instance ran the dock with a loopback test fixture. Approval and rejection each recovered from a simulated conflict. The 460px custom dock and 390px browser source retained the original line without horizontal overflow. Playwright also covered the 300px dock, tasks and the embedded queue.
- No live provider requests or on-air publication were required. Repository-wide Go checks also reported Windows temporary directory cleanup errors, a separate local mw5-jake pack version mismatch and existing lint findings in the Twitch and VK connectors and a local helper.

- The API package passed a serial rerun, as did Wails tests. The change passed strict OpenSpec validation and all 35 canonical capabilities passed normal validation. Global strict validation treats existing long requirement warnings as failures.
