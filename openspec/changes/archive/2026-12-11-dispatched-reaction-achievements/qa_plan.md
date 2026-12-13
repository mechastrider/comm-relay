Exercise both dispatch kinds, negative filters, skip/cancel/preview, deduplication, merges, history migration, aggregate unlocks, scoped image validation and portable round trips. Validate the MW5 author examples using the pack CLI. Run Go and frontend checks.

## Verification

- Upgraded schema 35 with retained and pruned replies, multi-candidate and legacy single-rule reactions, a first-time caller and non-dispatched jobs. Verified recovered IDs and downgrade.
- Verified that replay after audit deletion, viewer merge and profile reopen leaves the count at one. Verified simultaneous unlocks and historical thresholds during pending reconciliation. Targeted dispatch tests passed with the Go race detector.
- Ran the progression workspace Playwright suite on Chromium, Firefox and WebKit (24 passes), including desktop and narrow layouts. No new dock action or overlay protocol is introduced.
- Ran the stock pack validator on a temporary MW5 copy assembled with the six JSON blocks in the author guide. Re-export from a fresh profile reproduced all five achievements. A foreign image failed validation at `image_id`.
