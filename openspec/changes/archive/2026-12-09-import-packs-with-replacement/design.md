## Context

The transfer already supports explicit per-record resolution, selection filters, and a fingerprint for Settings preview and apply. A pack can also contain records that fail configuration validation after selecting the source.

## Goals

- Apply the source across an explicitly selected scope after review.
- Preserve local-only content and the normal validation, dependency and preview checks.

## Decisions

- Add an unchecked checkbox to the existing Settings import dialog. Keep it for that dialog session and label the apply button with the replacement action.
- Reuse the shared transfer decision for a source selection and include the mode in the plan token. Include both versions for a planned update.
- Expose the option with the `--replace-existing` CLI flag. Bulk replacement applies to section and ID selections. An explicit per-record choice takes precedence.
- Increase keyword-rule limits to 32 alternatives per group and 2000 characters per instruction across Settings and validation. This accommodates the MW5 pack while retaining field bounds and group matching semantics.
- Reuse the import field diagnostics in standalone validation, which runs the same record validators in a temporary profile. Document the Task entry point in the separate pack repository.

## Non-Goals

This change does not add whole-profile mirroring, pack-file changes, validation bypasses or new activation behavior.
