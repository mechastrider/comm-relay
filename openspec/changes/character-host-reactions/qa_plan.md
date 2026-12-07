# Verification

- Chat ingest tests cover exact GG matching, host replacement, disabled reactions, first-message classification and duplicate manual/automatic greetings.
- Service tests cover concurrent admission, moderation, failure, interrupted restart, linked identities, dispatch, history cleanup and session rollover. Named speech also runs with a chat name and no direct command binding. Mocked provider responses exercise synthesis and alert dispatch.
- Pack tests restore the same legacy pack twice, including a disabled alert as the portrait source. Assertions cover the retained image, style, command, derived chat name and inactive host settings.
- Chromium exercises host setup and persistence, character editing, queue and dock decisions, alert rendering, legacy navigation and forms. Visual layout checks compare shared controls at desktop and narrow widths in English and Russian.
- In native OBS Studio 32.2, the messages dock persisted pause against the local server and showed recovery when a provider was unavailable. A controlled GG queue response exercised the viewer, performer, candidate and both revision-checked moderation requests. Provider billing and live broadcast audio were outside this verification run.
