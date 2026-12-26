## Context
Operators currently select emotions from long textual descriptions without seeing the intended artwork.

## Goals
Preview cue portraits, enlarge the selected image and search an accessible gallery with compatibility hints.

## Decisions
Reuse the scene list, shared Dialog and button styles. Match by ID and description. Resolve direct and command-backed images using local assets. Use explicit labels for compatibility and preserve the existing focus return and Escape behavior.

## Non-Goals
No automatic signature conversion or changes to live dock operation.
