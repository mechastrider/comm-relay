---
name: dev-branch-workflow
description: Prepare CommRelay branches before repository tasks, synchronize main into dev, and route feature, hotfix and release pull requests.
---

# CommRelay branch workflow

Use `dev` to accumulate changes for stream testing. Keep `main` ready for a release or an independent hotfix.

## Before each repository task

1. Fetch current remote branches with `git fetch --prune origin`. If fetching fails, report that branch status is unknown. A stale local ref or a network error cannot establish that a remote branch was deleted.
2. Check for `refs/remotes/origin/dev`. If absent, create the remote branch from the fetched `origin/main` with `git push origin refs/remotes/origin/main:refs/heads/dev`, then fetch again. If another agent created it concurrently, inspect the remote result. Preserve any older local `dev` and uncommitted work.
3. Run `git rev-list --left-right --count origin/main...origin/dev`. The first number counts commits missing from dev. If positive, immediately tell the operator how far dev is behind and that synchronization is starting. The second number counts accumulated dev commits and can stay positive after synchronization.
4. Before starting changes, bring main into dev. Work from the fetched dev tip in a clean worktree or temporary branch. Run `git merge origin/main` (fast-forward when possible) and push the result explicitly to `refs/heads/dev`. Preserve both histories. On a concurrent update, refetch and recompute. Never force-push either shared branch.
5. If protection requires review, open or reuse a synchronization PR into dev and use a merge method that preserves main's ancestry. Report any pending review or unresolved conflict. Except for the hotfix case below, task work starts when a fresh fetch and `git merge-base --is-ancestor origin/main origin/dev` confirm synchronization. An open PR alone does not satisfy this check.

If merging main into dev produces a conflict and the operator explicitly requested an independent hotfix, report the conflict and the deferred synchronization immediately. Start the hotfix in a clean worktree from the fetched `origin/main` and target `main`.

## Choose the task branch and PR base

| Task | Start from | PR base |
| --- | --- | --- |
| Feature, routine fix, docs or tooling | Synchronized `origin/dev` | `dev` |
| Fix or urgent change the operator wants shipped independently | `origin/main` | `main` |
| Promote a stream-tested batch at the operator's request | Tested `dev` tip | `main` |

Use a separate topic branch for each feature or hotfix. Push that branch and explicitly set the PR base, e.g. `gh pr create --base dev --head <topic>`. Check the resulting base and head. Urgency alone can also mean priority within dev. If the intended release timing is ambiguous, ask whether the change must ship ahead of the current dev batch.

After a hotfix lands in main, fetch again and merge the updated main into dev, resolving any deferred conflict. Verify ancestry as above and report any conflict that still needs an operator decision. If the hotfix PR is still awaiting review, report the back-merge as pending.

For a release, record the stream-tested commit in the promotion PR and verify the head still matches before merge. If dev has advanced, confirm the expanded batch or promote from a branch at the tested commit. Use a history-preserving merge for promotion between the long-lived branches. Once promotion lands, synchronize dev again. Tagging and publication follow the operator's release request.
