## Context
Changing portraits needlessly invalidates paid recordings even when synthesis inputs are identical.

## Goals
Compare character ID, exact text, effective voice ID and effective delivery. Allow explicit reuse after listening to an existing file.

## Decisions
Hash the ordered JSON string array with SHA-256. Resolve image overrides before character defaults. Retain the prior recording while editing and bind late results only if recording inputs still match. Check full library revision and the expected signature on acceptance. Validate duration before updating the association. Never submit a provider request for this action.

## Non-Goals
No automatic signature conversion or changes to live dock operation.
