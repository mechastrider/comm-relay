## Context

The seasonal stylesheet shares frost across sources. Themes already clip alert corners.

## Goals / Non-Goals

Keep text still and sources transparent. Preserve card and fullscreen entry.

## Decisions

Choose drift once per new row. Animate only the decorative layer. Reveal banners with a centered mask so theme clipping and text geometry remain intact. Respect reduced motion.

## Risks / Trade-offs

A mask may cost an extra paint during entry. Keep it brief and release it at rest.
