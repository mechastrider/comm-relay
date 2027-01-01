# QA

Compare provider request bodies for prepare and verify with the stored snapshot. Exercise viewer and character isolation, new stream, aliases, legacy jobs, pending review, byte budget, histories longer than three, clear-history and restart. Inspect provider failures, missing usage and trace expiry. Exercise desktop and narrow job cards and moderation in the OBS Messages dock. Validate live reply quality separately against an explicitly configured provider.

## Verification evidence

Go tests and lint passed. The AI package passed the race detector. Frontend typecheck, lint, 45 unit tests, production build and 18 Chromium AI scenarios passed, including narrow dock approval with dialogue context and toggling capture against a real local server. A production Linux Wails build started under Xvfb with a temporary profile and returned job history with capture disabled. Native OBS and live model quality require the operator environment.
