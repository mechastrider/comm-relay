## Acceptance

- Run normal and simulator instances and verify endpoint gating and profile separation.
- Send messages from two actors, verify dock and overlay delivery, grant a reward from the dock and inspect diagnostics. Verify invalid input leaves the draft intact.
- Restart the simulator and verify the same viewer ID is available.
- Build the production desktop shell and server with embedded assets. Smoke-test native startup where the corresponding desktop environment is available.
- Run Go tests, lint, frontend checks and strict OpenSpec validation.

## Local verification

Chromium at 390 px submitted a line through the embedded page, displayed it in the dock and chat overlay, granted Lore Expert to Boris from the dock and displayed the award alert. A failed submission retained the draft and retry succeeded. The Linux production desktop under Xvfb handed the simulator URL to the browser launcher, reopened the profile with the 50-point award intact and fired an operator-defined show-leaderboard command. Native OBS and Windows/macOS desktop QA remain outstanding.

GTK window placement was also exercised under Xvfb with xfwm4. The previous binary logged both restore and save warnings in simulator mode. After the fix, moving and resizing to 920 × 650, closing through the window manager and reopening restored the same position and size in both simulator and normal mode.
