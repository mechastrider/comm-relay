# Profile persistence

Optional fields in the existing job JSON hold session ID, dialogue snapshot and provider metrics. Older jobs can be inspected and cannot enter a session window without a session ID. Migration 29 adds job-owned traces with 24-hour expiry and cascading deletion. Regular maintenance prunes traces and clear-history removes them immediately. The recording switch is in process memory. Restore a pre-upgrade profile backup when rolling back.
