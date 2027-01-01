# Design

Take the dialogue snapshot while claiming preparation under the AI service lock. Filter the bounded job history by stable viewer, stream session and target, selecting dispatched replies by dispatch time. Keep the latest suffix of three pairs within an estimated 1,500-token history budget. Use the same immutable exchanges in preparation and verification. Viewer text, including historical exchanges, is untrusted dialogue.

Capture optional wire bodies at the adapter boundary before HTTP headers are attached. Per-call metrics and the operator snapshot belong to the job. Fetch details on demand to avoid expanding queue polling or public broadcasts.
