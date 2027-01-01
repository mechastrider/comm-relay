## Decisions
Use the existing same-origin asset path for independent growing MP3 readers. Dispatch only when the job can play immediately. Queued work falls back to validated files. Limit output by complete MP3 frames. Preserve the single progression transaction when persisting later measurements. Use deadline-bound transports without redirects. Never log voice requests or secrets in diagnostics.
## Tradeoffs
Browser buffering adds latency. Preserve full-file validation for isolated samples, recordings and award attachments. Wait for Russian listening QA before changing fresh-install defaults.
