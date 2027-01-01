---
name: release-preparation
description: Check CommRelay release readiness, prepare the next release on dev, or review a stream-tested candidate before promotion to main. Use for pre-release audits and release checklists. For standalone release notes use changelog.
---

# Prepare a CommRelay release

Answer whether a specific build can ship, what remains, and what the operator must decide. Report in the operator's language. Run commands from the repository root.

## Scope and candidate

Follow [dev-branch-workflow](../dev-branch-workflow/SKILL.md) first. If remote state is unknown, mark the assessment provisional.

- For a readiness question, inspect and report after branch synchronization. Keep files, PRs and releases unchanged.
- For requested preparation, fix agreed issues in topic PRs into dev. Keep independent artwork reviewable separately. Recheck the integrated candidate after merges. Route an explicitly independent hotfix through the hotfix workflow.
- Promotion, merging, tagging, publishing and deploying each require coverage by the operator's request. A request to prepare a release ends before promotion.

Record the baseline and candidate before reviewing them.

```bash
base=$(git rev-parse origin/main)
candidate=$(git rev-parse origin/dev)
git merge-base --is-ancestor "$base" "$candidate"
git log --oneline "$base..$candidate"
git diff --stat "$base...$candidate"
git diff --check "$base...$candidate"
gh release view --json tagName,publishedAt,url
gh pr list --state open --base main --head dev
gh pr list --state open --base dev
```

Use a clean checkout at the candidate for file-based checks. Report local changes and pending PRs separately. Verify the last published release tag against main history and inspect any intervening main commits for unreleased work or shipped hotfixes. A tag alone does not establish publication. Propose a version using [changelog](../changelog/SKILL.md) if none was supplied.

## Reconcile OpenSpec

1. Run `openspec list --json` and `openspec validate --all --strict`. Match the CLI version in `.github/workflows/ci.yml` when reproducing CI. Capture failures, including those outside the current diff.
2. Inspect `openspec status --change <name> --json`, tasks, deltas, code and tests for each active change. Identify every implemented change awaiting archival, including older work. Leave future proposals active. Record incomplete manual QA honestly.
3. During preparation, use `openspec-sync-specs` and `openspec-archive-change` for all completed changes. Reconcile overlapping deltas against final behavior. Preserve newer requirements and unrelated scenarios. Check additions, modifications, renames and removals, including newly introduced capabilities.
4. Apply each delta once. Allow normal archive synchronization for pending deltas. Use `--skip-specs` only after verifying an equivalent sync already landed in the canonical specs. Resolve validation errors and review incomplete tasks before archiving. Never mark unperformed tests complete.
5. Inspect the archive diff for lost files and broken relative links. Repeat the inventory and full strict validation. Report totals, warnings and reasons for any remaining active work.

## Edit the release story

Compare features in the candidate with their implementation on main and the published build. Use the commit log to find changes, then verify the actual user experience.

- Edit only `## [Unreleased]` in `CHANGELOG.md` following [changelog](../changelog/SKILL.md). Write concise Russian bullets grouped by user outcome. Deduplicate across sections. Omit reverted work, internal maintenance and marketing assets.
- For a feature introduced and repaired entirely on dev, describe its final behavior once. For example, fold a repaired save button in a new editor into the editor announcement. Keep a separate fix when users of a shipped editor could encounter the defect.
- Cover defaults, compatibility, migration steps, paid dependencies and known limitations where relevant. Check historical sections remain intact. Verify install instructions and archive names in `README.md` and `README.en.md` against `.github/workflows/release.yml`.
- Set `version` to the proposed tag and run `bash scripts/prepare-changelog.sh "${version#v}" --check-only`. Separately check for an existing version heading, remote tag and GitHub release. The script can succeed for an existing section. Leave dating and promotion of Unreleased to the release workflow.

## Verify the build and upgrades

Inspect `.github/workflows/ci.yml` and `.github/workflows/release.yml` for current tool versions, job conditions and platform coverage. For the promotion PR, check `gh pr view <number> --json url,baseRefName,headRefOid,isDraft,mergeable,mergeStateStatus,reviewDecision,statusCheckRollup` and `gh pr checks <number>`. Match evidence to the candidate and current base. CI runs on PRs and main pushes. Track main-only checks such as macOS placement separately.

Use existing CI evidence for the same revision and run missing or affected checks locally where possible. Build the admin before Go embeds it.

```bash
npm ci
npm run build
npm run typecheck
npm run lint
npm test
go build ./...
go test ./... -race -count=1
golangci-lint run ./...
npm run test:e2e -- --project=chromium --project=webkit
```

Use the Playwright setup in CI. Check Windows desktop and CLI packaging and affected native targets. Record unavailable environments, skipped jobs and pending runs separately from passes.

- For persistence changes, inspect migrations and `internal/store/profile_preflight.go`. Use a disposable previous-version profile. Verify backup creation where applicable, upgrade, integrity, restart, settings, history and media. Rehearse rollback with the previous binary and a full pre-upgrade copy. Protect live data and credentials.
- For portable content changes, follow the AGENTS content-pack checklist. Test export → fresh profile import → re-export, older packs, omissions and conflicts. Verify IDs, references, media and profile-only boundaries through the affected UI, scripts and CLI.

## Audit operator workflows

Use [ux-audit](../ux-audit/SKILL.md) on changed journeys and adjacent high-risk actions. Prioritize lost data, wrong on-air actions, blocked tasks and misleading state. Record reproducible findings and severity before fixing. Retest each fix. Follow [comm-relay-admin-ui](../comm-relay-admin-ui/SKILL.md) for admin changes.

- Walk from normal navigation through setup, execution, confirmation and recovery with OBS closed. Compare with a named sibling screen. Check desktop, narrow and mobile widths, Russian and English, keyboard focus, scrolling, long labels, empty and populated states, errors and retry.
- For shared actions, verify dock parity and state updates in both directions. Check overlay transparency, message limits and reconnects. For audio, verify app monitoring and OBS, mute, volume, cancellation and isolated previews without double playback.
- Distinguish browser smoke, packaged Wails, native OBS and live-stream evidence. Use isolated fixtures. Avoid real broadcasts and paid provider calls unless authorized.

## Review public materials

Check whether the new release changes the landing page story, examples, screenshots, integration links or limitations. Refresh only stale or requested material. Use [comm-relay-landing](../comm-relay-landing/SKILL.md) for `site/`. Verify download links, localized copy, alt text and social metadata.

For a visual refresh, use [brand](../brand/SKILL.md) and [banner-design](../banner-design/SKILL.md). When the direction is open, show one draft with text for review before producing localized variants. Check both README posters (`docs/images/commrelay-vX.Y-{ru,en}.webp`) at display size and the crop of `site/assets/social-card.jpg` at 1200×630.

For site changes follow `.github/workflows/landing.yml`. Package to a temporary directory with `node scripts/package-site.mjs`, serve locally and run `node scripts/check-site.mjs` against the packaged URL. Inspect responsive layouts, reduced motion and media playback. Use the PR artifact for review. Tag pushes and manual dispatch can deploy publicly.

## Decide and hand off

Find the tested build and result in operator messages, PR discussion or build records. Ask only for missing evidence. Resolve the tested SHA, verify ancestry and inspect `git diff <tested>..<candidate>`. Separate presentation-only edits from runtime changes and name affected journeys to retest. Never extend a live-test claim to a newer build.

Report a concise decision with the following fields.

| Field | Include |
| --- | --- |
| Verdict | Ready for promotion, blocked, or awaiting evidence, with the reason |
| Scope | Proposed version, published baseline, main and candidate SHAs, PR links and pending exclusions |
| Live test | Tested SHA, operator result, subsequent changes and required retests |
| Checks | Strict totals, active changes, changelog, CI, upgrades, UX, OBS and public materials with evidence |
| Next actions | Blocking failures, missing checks, accepted risks, optional improvements and owner of each decision |

When promotion is requested, reuse the matching PR into main or open one. Record the stream result and SHA. Fetch again immediately before merge and compare the PR head, base and checks. If dev advanced, confirm the expanded batch or promote from the tested commit on a separate branch. Preserve history and synchronize dev after promotion.

Before an authorized tag, verify the promoted main revision, main-only checks and unchanged release scope. The release workflow reads the current main changelog. After publication check release notes, packages and landing deployment, then synchronize the changelog commit back into dev. Use [release-announce](../release-announce/SKILL.md) for requested announcement drafts.
