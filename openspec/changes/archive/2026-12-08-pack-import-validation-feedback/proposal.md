## Why

The import report displays differences between records when the resulting profile configuration is rejected. It drops the field errors, leaving operators without a way to identify what to correct.

## What Changes

- Display the fields and reasons that blocked an import in preview and after apply.
- Identify the offending keyword rule field when host content fails validation.
- Preserve record comparison and the ability to revise a previously available conflict decision.

## Capabilities

### Modified Capabilities

- `content-packs` — report validation failures in Settings and CLI transfer results.

## Impact

The shared transfer report and its Settings and CLI consumers change. Git pack files, backups, selection semantics and profile storage keep their existing contracts.
