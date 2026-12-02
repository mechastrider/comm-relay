# Distribution Plan
## Artifact Matrix
Existing server and desktop packages; no signing/package changes.
## Build Reproducibility and Provenance
Build frontend before Go embeds; existing lockfiles/toolchains.
## Install / Upgrade / Downgrade / Uninstall
Fresh setup stays valid but unavailable until configured. Old experimental flags no longer gate requests. Preserve existing command conflicts. Restore backup when downgrading.
## Update Channels and Compatibility
No channel or minimum OS change.
## Data Migration and Rollback
Additive JSON fields only; preserve catalog and job history.
## Release Notes and Support
Russian Unreleased behavior notes and setup documentation.
## Authority Boundary
No signing, notarization, upload, release or unauthorized paid provider calls.
