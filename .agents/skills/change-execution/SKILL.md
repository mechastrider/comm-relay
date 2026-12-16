---
name: change-execution
description: "Run one full change when explicitly invoked or selected by project instructions or an active adapter. Implement locally by default, verify, review and close out."
disable-model-invocation: true
---

# Execute one change

Use [work-intake](../work-intake/SKILL.md) once, reusing an existing brief.
Ordinary requests for intake, planning, exploration or delegation alone do
not activate this cycle. Explicit invocation authorizes the in-repository
cycle through applicable OpenSpec sync and archive. Honor narrower scope and
project instructions. Publishing, deployment, external writes, push, PRs,
destructive cleanup and scope expansion require their own authority.

## Establish scope

Read project instructions, requirements and relevant local skills. State the
outcome, tier, profile, change and planned checks. Resolve material product
decisions before scaffolding. Stop before implementation for unresolved scope,
behavior, compatibility, architecture, migration or QA decisions. Separate
deferred follow-ups from blockers. Reclassify as risk or scope changes.

Before writing, capture git status including untracked files, staged and
unstaged diffs and a list of paths owned by this run. Preserve existing work.
Reconcile paths after each milestone. Pause for direction on unexpected edits
or overlaps that cannot be isolated.

| Tier | Plan and execution |
|---|---|
| 1 | Direct change, focused checks, light diff review for trivial work |
| 2 | Short plan or base spec-driven change, one coherent implementation |
| 2.5 | Profile design and one broad apply unless independent boundaries exist |
| 3 | Profile design, incremental milestones, profile QA and independent review by default |
| 4 | Stop and route to the project's product-foundation workflow |

## Plan and implement

The session agent owns design, code, tests, integration, acceptance and
closeout. Work locally by default. Consult [delegation](references/delegation.md)
only for a concrete benefit or required independence. A tier or milestone
never requires a separate implementer.

Group domain, storage, API, UI, tests, fixtures and necessary fallout by
observable outcome. Split at independently verifiable milestones, migration
boundaries, stable component contracts or substantial review/QA boundaries.
State the milestone checks before starting. Keep worker assignments, retries
and model names out of durable specifications.

For OpenSpec changes read the installed universal skill before each operation.
Preserve the selected --store flag throughout. Use CLI JSON for schema, paths,
dependencies, action context and instructions. Never guess artifact paths.

1. Use openspec-propose for new planning sets and openspec-update-change for
   revisions. Verify installed schemas, scaffold via the CLI and read each
   dependency from disk. Honor revision confirmations and schema skip rules.
   Only an authorized full cycle continues beyond planning.
2. Follow openspec-apply-change. Before each milestone refresh
   `openspec status --change <slug> --json` and
   `openspec instructions apply --change <slug> --json`. Stop on blocked.
   On all_done proceed to outstanding gates. Read every contextFiles path,
   apply dynamic instructions, context and operationGuidance locally or pass
   them to the delegate.
3. Inspect the complete diff and run focused acceptance. Only the owner marks
   tasks complete after evidence covers the whole requirement. Refresh apply
   state after updates. Checkpoint accepted milestones per project policy.
   For direct changes keep applicable requirements and main specs current.

## Verify and finish

Run [verification](references/verification.md) and [review](references/review.md).
Self-review every change. Default to additional independent review for Tier 3
or material risk at any tier. Never claim independence for self-review.
Use [recovery](references/recovery.md) for failures and unavailable checks.

Before sync or archive require all promised behavior evidenced or validly
skipped, green decisive checks, required reviews complete, CRITICAL=0,
HIGH=0 and no blocking evidence gaps. Verify consistency of active artifacts,
requirements and code. Run OpenSpec validation and project doctor checks as
applicable. Use openspec-sync-specs and openspec-archive-change with their
prompt, merge verification and completion rules. Stop only processes started
by this run. Follow project rules for commits, notifications and retrospective.

Report status (DONE, BLOCKED or STOPPED with reason), outcome, tier/change,
milestones, verification and QA evidence, review mode and findings, OpenSpec
state, any delegation and remaining risks. Omit unused roles.
