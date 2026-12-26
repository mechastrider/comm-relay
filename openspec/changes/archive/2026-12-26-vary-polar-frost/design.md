## Context

The same SVG supplies frost to several surfaces.

## Goals / Non-Goals

Break up repeating chat patterns without adding motion or changing row geometry.

## Decisions

Split the shared artwork into ice and flake layers with independent horizontal phases and different repeat distances. Derive phases from the message identity and use a per-row fallback for missing IDs.

## Risks / Trade-offs

Some flakes can coincide with ice. Keep flakes in front and verify the combined result in Chromium.
