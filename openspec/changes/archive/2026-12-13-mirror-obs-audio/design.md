## Decisions

Keep the existing default-on preference and bounded alert scheduler. Attach promotion speech by event ID. Schedule screen effects independently on the same closable audio context, using Studio levels and a shared timing seed. OBS-only URL overrides and mixer levels are outside the application. Older frames use local randomness. Previews never enter the live monitor.

## Risks

Capturing both desktop audio and OBS sources can double sound. Keep the existing disable control and explain this risk. Browser autoplay can require a gesture. Never replay a missed cue after recovery.
