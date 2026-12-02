---
name: form-field-help
description: Per-field help for complex inputs and safe entry for secrets. Use when building or reviewing API key, token, OAuth client secret, or other credential fields, or when a field needs more than a one-line hint.
---

# Form field help

When a form field needs more explanation than a one-line hint but less than a
full wizard, attach contextual per-field help instead of one long form-level
`<details>` block. The user opens guidance only for the field they are filling.

This applies to any complex or sensitive input — credential fields (API keys,
tokens, OAuth), connection strings, regex/expression inputs, fields with
strict formatting rules — in any form, not just admin or settings screens.

## When to use

- A field whose correct value depends on steps performed elsewhere (e.g. a
  permission checklist for a token, where to find a value)
- A field where a one-line hint is too little but a full wizard is too much
- Recovery guidance shown after a server-side validation failure

## Pattern

1. **Label row** — place the help trigger beside the field label inside a
   block-level container (a `div`), not a `span` wrapping the trigger. An
   interactive control or dialog inside an inline element is invalid HTML.
2. **Short hint** — keep a one-line summary directly under the input; the dialog
   holds the long form.
3. **Dialog content** — put step-by-step instructions in a native `<dialog>`
   opened on click/tap via `showModal()`. Use the `title` attribute only as an
   optional desktop hover supplement, never as the sole affordance (no touch,
   no keyboard).
4. **Separate content per value type** — variants of the same field can need
   different guidance (e.g. read vs write tokens have different permission
   lists); don't share one generic block.
5. **Validation-failure hints** — when the server rejects a value, render a
   contextual recovery hint inline next to the error, not in a modal the user
   must reopen.

## Secret inputs

Use a masked input (`type="password"`) with `autocomplete="off"` for API keys,
access tokens, OAuth client secrets, and passwords for external connections.
Apply this even when the field needs no help dialog.

With sample form history present, focus the field and type a dummy value in
the target browser or embedded webview. Check that the input masks the value
and that saved-input suggestions do not appear.

## Checklist

- [ ] `aria-label` on the trigger button; dialog has `aria-labelledby`
- [ ] Dialog reuses an existing modal style for visual consistency
- [ ] Steps interpolate known dynamic values (e.g. owner/repo) when available
- [ ] No secrets or example tokens in the help text
