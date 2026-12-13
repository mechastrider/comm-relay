## Audit coverage

- Run the isolated full browser matrix and the focused Pult acceptance cases on Chromium, Firefox and WebKit. Include direct fragment navigation, guarded save, parallel edits, inline validation, editing under a filter, tab overflow and narrow Studio previews. Check the diagnostics fixture against the server's state field.
- Compare Commands, Awards, Progression and Studio at 390 and 1440 CSS pixels with axe. Check navigation on both sides of 860 pixels and save status at 860, 861, 900 and 990 pixels. Repeat keyboard return, rapid entry of command aliases and frame replacement.
- Verify that both native and same-origin dock frames use the correct bridge. Use disposable profiles in Windows WebView2 and portable OBS. Check inline decisions, collapsed rows and preserved history without broadcasting or contacting paid providers.
- Verify public configuration ETag changes, rejection of stale writes, and legacy writes without preconditions. Repeat the overlapping screen effect test using the outcome for the expected message.

## Verification notes

The focused Windows acceptance run passed 96 cases with two Chromium-only shell checks inapplicable on other engines. Tested the close veto for an edited reaction and an unannounced task in Wails. OBS 33.0.3 rendered a 300 px browser source and 460 px custom dock and accepted the two inline decisions using local fixtures. All 36 focused axe scans passed the tab structure and contrast rules.

The three Linux audience references were reviewed against the original audit captures. The narrow design replaces the clipped table with cards. Desktop typography and toolbar spacing follow the accepted migration. Viewer detail and OBS setup snapshots now run independently. Windows comparisons used isolated local references. The remaining Linux reference images need verification on a Linux runner.

The Windows WebKit build lacks Web Audio and could not exercise several playback cases. The same seven audio failures reproduced with the pre-change web assets. The external MW5 Jake fixture uses schema version 2 where the existing Go test requires version 1. No external packs were modified.
