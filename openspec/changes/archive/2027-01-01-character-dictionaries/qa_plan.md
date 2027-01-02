# Qa Plan

## Scenarios

Exercise fuzzy names, short codes, overlapping matches and follow-ups. Verify pack round trip, independent record conflicts, old packs, editor persistence, narrow layout and private context visibility. Check the dock in OBS with a dispatched addressed reply.

## Verification evidence

Automated tests cover article-level pack conflicts, a clean profile round trip, absent sections, matching and reconstructed context after service restart. The provider test inspects both generation and verification payloads. Chromium exercises manual editing and persistence at desktop and narrow widths, plus reference inspection and approval in the embedded queue at 340 × 440. Native OBS Studio is unavailable on the build host.
