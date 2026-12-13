## Decisions

The local matcher collects one candidate per enabled matching rule in operator order. Every required phrase group must match. The model receives the candidates and a catalog scoped to their characters and images. Preparation checks relevance and moderation together and returns a rule ID for any answer. Validate the rule, performer, image, text and segments before review or synthesis. Explicit interactions retain their independent verification stage.

Budget a live preparation attempt when it starts. Count provider errors and silent decisions. Start the shared pause at successful alert dispatch; audio playback in OBS has no acknowledgement. Private previews use the provider slot without consuming live budget. Recent attempts and dispatch time stay in process memory.

New profile keys avoid treating a legacy per-rule allowance as a shared budget. Missing keys take the shared defaults, including during upgrades. Existing content-pack rule IDs, priority and references are unchanged; these limits belong to the profile. The reviewed job carries the model-selected rule and character for the existing OBS dock workflow.
