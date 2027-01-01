# Distribution Plan

## Artifact Matrix

| OS/architecture | Package/artifact | Signing/notary | Smoke target |
|---|---|---|---|
| Windows amd64 | ZIP | Existing policy | Desktop and narrow OBS dock |
| macOS universal | ZIP | Existing policy | Sleep and resume |
| Linux amd64 | tar.gz | Existing policy | Desktop and dock reconnect |

## Build Reproducibility and Provenance

Use the release workflow and pinned lockfile. Build admin before embedding. Record commit and artifact checksums.

## Install / Upgrade / Downgrade / Uninstall

Keep current portable layout, minimum OS and profile retention. Smoke-test clean launch and profile upgrade. Close the app before replacing binaries.

## Update Channels and Compatibility

Keep current channels. Refresh dock assets after upgrade. Verify empty and title-only starts.

## Data Migration and Rollback

Back up the closed profile before migration. Preserve a separate copy of newer data before restoring the previous binary and matching backup.

## Release Notes and Support

Document remembered automatic timing, temporary extensions and how to disable timing in OBS. Collect versions and sanitized error details for failures.

## Authority Boundary

This plan does not authorize signing, notarization, upload, or release.
