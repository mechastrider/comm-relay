## Why

Switching to an older build can discard newer settings during a whole-document save. The desktop profile also carries reusable credentials in plaintext.

## What Changes

Adopt the existing SQLite database for operator settings and character catalogs. Import the v0.6.2 settings contract once. Use go-keyring on desktop, explicit files and optional static environment bindings for headless.

## Capabilities

Modify config-store and introduce profile-credentials for both launch modes. Operators manually recover experimental characters from the archived JSON.
