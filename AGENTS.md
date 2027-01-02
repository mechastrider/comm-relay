# Agents Guide — CommRelay

This guide is for AI agents working on **CommRelay** — a local Go application that aggregates streaming chat (Twitch, YouTube, …) and feeds an OBS Browser Source overlay.

Product brief: [`docs/concept.md`](docs/concept.md) (Russian). Interactive-system hub and idea registry: [`docs/interactive/`](docs/interactive/) (Russian). Next horizon: [`docs/roadmap.md`](docs/roadmap.md) (Russian). Open product/UX questions (unresolved): [`docs/open-questions.md`](docs/open-questions.md) (Russian). Canonical implemented behavior: [`openspec/specs/`](openspec/specs/).

## Branch workflow

Before each repository task, follow [dev-branch-workflow](.agents/skills/dev-branch-workflow/SKILL.md) to check remote branches, restore a missing `dev` from `main`, and bring `main` into `dev` before starting work. If that merge conflicts, an explicitly requested independent hotfix may start from `origin/main` once the conflict is reported. Resume synchronization after the hotfix lands. Feature PRs target `dev` by default. Independent hotfixes and promotion of a stream-tested batch target `main`.

## Project Overview

- **Local-only**: no cloud relay; one binary, HTTP + WebSocket on localhost.
- **Current product**: Twitch IRC, YouTube Live (page or OAuth), VK Live, WebSocket overlay, admin UI, OBS dock, emotes, and overlay presets as plain HTML/CSS/JS.

## Architecture (target)

```text
comm-relay/
├── cmd/comm-relay-server/    # headless HTTP server, graceful shutdown
├── cmd/comm-relay-desktop/   # Wails desktop (build tag `wails`)
├── internal/
│   ├── bootstrap/        # config load, wiring, runnables
│   ├── config/           # config.json read/write
│   ├── bus/              # internal event channel (ChatMessageReceived, …)
│   ├── connector/        # platform connectors (twitch, youtube, …)
│   ├── api/              # HTTP routes, WebSocket /ws, static admin/overlay
│   └── overlay/          # embedded or served static assets (optional split)
├── web/                  # React/TypeScript admin; static HTML/CSS/JS overlay + dock
├── openspec/             # spec-driven planning (config, specs, changes)
├── docs/
│   ├── concept.md
│   ├── interactive/       # vision + initiative backlog/status registry
│   ├── roadmap.md
│   ├── open-questions.md   # unresolved product/UX questions (not a spec)
│   ├── research/           # durable deep dives and dated archives
│   └── task-tracker.md     # archived CR delivery history
└── .agents/skills/
```

## Core Principles

1. **Unified chat model**: connectors map platform messages to `ChatMessage`; overlay never branches on platform specifics beyond display metadata.
2. **Resilience**: auto-reconnect per connector; one connector failing must not crash the process.
3. **Simple deployment**: single executable, Windows-friendly, minimal memory.
4. **Logging**: `github.com/muonsoft/clog` (on `log/slog`) — Debug/Info/Warn/Error — see skill `golang-logging`. Important product events and silent skips must be observable via logs and/or diagnostics counters — see skill `comm-relay-observability`.
5. **Small, explicit changes**: match existing package layout; plan behavior changes as OpenSpec deltas; triage stream/session ideas through `docs/interactive/backlog.md`; update `docs/concept.md` / `docs/roadmap.md` only when the product contract or committed horizon changes; capture unresolved product/UX questions in `docs/open-questions.md` instead of coding or roadmap churn.
6. **Changelog for user-visible work**: when a task changes **product behavior** a streamer or OBS operator would notice — config, API contract, admin/overlay/dock UX, connectors as experienced in the UI, or README/FAQ text that changes install, setup, or how to use the app — append concise Russian bullets to `CHANGELOG.md` under `## [Unreleased]` (skill `changelog`). **Skip** marketing and repo-only edits: promo/hero images, banners, screenshots, typos in README that do not change instructions, refactors, file/module splits, tests-only, lint, or internal agent/tooling — even if `web/admin`, `web/overlay`, or README files changed. Never erase or rewrite existing `## [X.Y.Z]` sections while editing Unreleased.

7. **Content pack compatibility**: when a feature changes a content data structure, adds fields to existing content, or introduces a content section, discuss the impact on Git backups during design. Use the [content pack specification](openspec/specs/content-packs/spec.md) to identify what should travel with the pack and what stays in the profile. If the boundary is unclear, ask the operator and record the decision in the proposal.

8. **Live audio**: Consult the [speech journal](docs/research/speech.md) before changing speech prompts, synthesis or playback. Record reusable positive and negative findings there, distinguishing listening observations from automated checks.

   Every sound played by a CommRelay OBS source must also play in the application by default, even with OBS closed. Respect the app monitoring switch, event volume, silence, timing and cancellation. Verify both playback paths and avoid duplicating isolated previews.

9. **Operator controls**: CommRelay is the primary control surface. Every operator action must be discoverable through normal application navigation and usable with OBS closed. Include current state, decision context, execution, confirmation and failure recovery. A dock URL, API, preview or rehearsal cannot satisfy this requirement. The OBS messages dock is an optional shortcut for a subset of time-sensitive actions. Every shortcut must have an in-app equivalent with the same effects and safeguards.

## Language Conventions

- Code identifiers and Go comments: English.
- Agent skills (`SKILL.md`), `AGENTS.md`, and OpenSpec artifacts: English.
- `docs/concept.md`, `docs/interactive/`, `docs/roadmap.md`, `docs/research/`, and `docs/open-questions.md` may stay in Russian as product and research documentation.

## Interactive research and ideas

Raw stream transcripts, screenshots, and session analyses stay outside Git under `var/session_analysis/`. Durable ideas and their lifecycle live in [`docs/interactive/backlog.md`](docs/interactive/backlog.md); do not turn raw session output into roadmap commitments or implementation tasks automatically.

**Workflow:** skill [`interactive-research`](.agents/skills/interactive-research/SKILL.md) — deduplicate observations, verify current behavior against canonical specs, assign stable `INT-NNN` ids, and route items to research, open questions, roadmap, or OpenSpec. Never link committed documentation to a local `var/` path.

## Open questions

Unresolved product/UX decisions live in [`docs/open-questions.md`](docs/open-questions.md). **Workflow:** skill [`open-questions`](.agents/skills/open-questions/SKILL.md) — when to capture, triage, promote to roadmap/OpenSpec, and guardrails (no code without explicit human approval; no CHANGELOG entries).

## Agent Skills

Skills live in **`.agents/skills/<name>/SKILL.md`**. Read the relevant skill before implementing in that area.

**Priority:** project skills → user rules → `.cursor/rules/*.mdc`.

### Domain

| Skill | Use when |
|-------|----------|
| `comm-relay` | Product behavior, `ChatMessage`, platforms, overlay/OBS requirements; **desktop web shell** paths (`desktop-save.js`, Wails `DesktopAPI`) |
| `backend-structure` | Adding packages under `cmd/`, `internal/` |
| `api-conventions` | HTTP routes, WebSocket `/ws`, JSON shapes — **API is POST-action, never REST** — mutations are `POST /api/<resource>/<action>`; no `PUT`/`DELETE`/`PATCH` or `{id}` paths (guarded by `internal/api/router_guard_test.go`). |

### Go backend

| Skill | Use when |
|-------|----------|
| `comm-relay-backend-golang` | Go style, layers, connectors, bus |
| `golang-errors` | Error wrapping and sentinels (`github.com/muonsoft/errors`) |
| `golang-logging` | `github.com/muonsoft/clog`, contextual logging |
| `comm-relay-observability` | Product event logs, bus/WS drop counters, command/award observability, stream incident debugging |
| `golang-validation` | Optional: `github.com/muonsoft/validation` for config/API DTOs |
| `golang-tests` | Handler and connector tests (`api-testing`, testify) |
| `runnable-background-processes` | Connectors and workers via `pior/runnable` |
| `connector-oauth` | YouTube (and similar) OAuth flows in the admin UI |

### Frontend

Before creating or changing a React admin page, settings tab, form or dialog,
read [comm-relay-admin-ui](.agents/skills/comm-relay-admin-ui/SKILL.md).
This project-owned skill maps the existing design system to components and CSS;
it applies to experimental features as well. Choose a sibling surface as the
visual reference and verify rendered consistency, not just functional behavior.

| Skill | Use when |
|-------|----------|
| [comm-relay-landing](.agents/skills/comm-relay-landing/SKILL.md) | Static marketing site in `site/`, Russian feature stories, demo screenshots, responsive checks and publishing. |
| `comm-relay-admin-ui` | React admin page composition, shared components/tokens, and visual consistency review; required for new or changed admin surfaces. |
| `web-static-frontend` | Static OBS overlay/dock and packaged-shell constraints. Admin uses React/TypeScript; preserve API and surface contracts. |
| `web-constrained-layout` | Height-capped admin dialogs and split panes (scroll the body; do not clip). Shared web layout skill — not desktop windowing. |
| `ux-form-practices` | Connect forms, settings, accessibility |

### Release and docs

| Skill | Use when |
|-------|----------|
| [release-preparation](.agents/skills/release-preparation/SKILL.md) | Check release readiness, prepare a candidate on dev, and verify stream evidence before promotion to main |
| `changelog` | Editing `CHANGELOG.md` or writing user-facing release notes |
| `release-announce` | Short Russian social posts (Telegram/VK/Twitter) for a version — `CHANGELOG.md` as source, friendly meaning-first streamer wording |
| `interactive-research` | Triage stream/session notes, maintain `docs/interactive/backlog.md`, and reconcile initiative status with OpenSpec |

### Hub / devtools

| Skill | Use when |
|-------|----------|
| `skill-authoring` | Editing or publishing skills in `muonsoft/skills` — hub vs consumer boundaries, `catalog.yaml`, `lint-hub` |
| `work-intake` | Default research-first entry point for an idea, symptom, question, or underspecified request; investigate the repo before asking and select the appropriate OpenSpec profile/tier |
| `open-questions` | Unresolved product/UX decisions in `docs/open-questions.md` — capture, triage, promote to roadmap/OpenSpec; no implementation without explicit human approval |
| `change-execution` | Opt-in workflow for implementing, verifying, reviewing and closing out one change |
| `codex-orchestration` | Opt-in Codex adapter for `change-execution`. The session agent implements and verifies by default. |
| `openspec-propose` | Create a change and generate all planning artifacts in one step |
| `openspec-explore` | Think through ideas, problems, and requirements before or during a change |
| `openspec-apply-change` | Implement tasks from an existing change |
| `openspec-update-change` | Revise a change's planning artifacts and keep them coherent |
| `openspec-sync-specs` | Sync canonical specs from a change without archiving |
| `openspec-archive-change` | Archive a completed change |

Ordinary task requests start with `work-intake`. Use the full execution
workflow only when explicitly requested or selected by project instructions.

## OpenSpec workflow

Changes that alter observable behavior are planned using **OpenSpec** (CLI `openspec` 1.8+). Specs describe shipping behavior captured from code; future work is a delta against `openspec/specs/`. Stream-derived ideas are first triaged into `docs/interactive/backlog.md`; a backlog entry is not authorization to implement. For an idea, symptom, or request without a detailed task, start with `work-intake`; it researches the repository and selects the smallest adequate schema before proposal work.

**Key paths**

| Path | Purpose |
|------|---------|
| `openspec/config.yaml` | Project context + per-artifact rules used by the CLI |
| `openspec/specs/<slug>/spec.md` | Canonical specs (living documents, updated in-place) |
| `openspec/changes/<date>-<name>/` | In-progress change proposal |
| `openspec/changes/archive/` | Completed changes (decision record) |

**Schema selection**

| Schema | Use in CommRelay |
|--------|------------------|
| `spec-driven` | Built-in lightweight override for bounded changes that need only proposal/specs/design/tasks |
| `desktop-change` | **Project default.** General CommRelay product work plus Wails shell, Windows/platform integration, filesystem/IPC, install/upgrade, or packaged desktop behavior |

Only the primary project profile is vendored. Represent cross-layer admin,
overlay, HTTP/WebSocket, persistence, connector, and distribution work with
`desktop-change`; mark irrelevant profile artifacts `Not applicable` as their
templates instruct. Installing another full profile is an explicit project
configuration change, not a side effect of task intake.

The active schema determines the artifact graph. The lightweight
`spec-driven` sequence is shown below. Omitting `--schema` uses the configured
`desktop-change` default; use an explicit override only when `work-intake` or
the user selects another profile.

1. `proposal.md` — Why (problem/opportunity, affected capabilities)
2. `specs/<capability>/spec.md` — What (WHEN/THEN/AND requirements per capability)
3. `design.md` — How (decisions, tradeoffs, non-goals)
4. `tasks.md` — Implementation checklist (grouped by area, each item ≤ 2 h)

**CLI** (`openspec` must be installed)

```bash
openspec new change "<name>"                         # scaffold a new change
openspec new change "<name>" --schema "<schema>"     # select a full profile explicitly
openspec schemas --json                             # list available profiles
openspec status --change "<name>" --json            # check artifact status + next steps
openspec instructions <artifact> --change "<name>"  # get template for next artifact
openspec archive "<name>"                            # archive a completed change
```

Use the universal **skills-only** OpenSpec delivery from `.agents`
(`openspec config set delivery skills`). OpenSpec behavior comes from those
skills and the CLI; do not add a second provider-specific OpenSpec workflow.

## Backend Guidelines

- Go under `cmd/` and `internal/`.
- **Muonsoft stack:** `github.com/muonsoft/errors`, `github.com/muonsoft/clog`, `github.com/muonsoft/api-testing` (tests). See skills `golang-errors`, `golang-logging`, `golang-tests`.
- Do not use `fmt.Errorf` for wrapped errors.
- Do not use bare `slog` in `internal/` business code — bootstrap/middleware bind loggers with `clog.NewContext`.

## Completion Checklist For Agents

Before reporting a task as done:

- For changes to portable content, update the shared importer and exporter, affected scripts, CLI and Settings section selections, and the content pack spec as needed. Verify that export → import into a fresh profile → export preserves the affected fields, IDs, references and media. Check that older packs still import and that importing a missing field or conflicting record preserves existing content according to the pack spec.
- Review `git diff` — only relevant files changed.
- `gofmt` / `goimports` on touched Go files.
- `go test ./...` (or targeted packages); `-race` when changing concurrency.
- `golangci-lint run ./...` (config: `.golangci.yml`, v2).
- For frontend edits: `npm ci` (once), `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and relevant Playwright regression (`npm run test:e2e`). Build before Go embeds the admin.
- If you touched ingest, bus, commands, awards, connectors, or WebSocket delivery: verify logging and `pipeline` counters per skill `comm-relay-observability`.
- If the change is user-visible product behavior (see Core Principle 6 and skill `changelog`): update `CHANGELOG.md` under `[Unreleased]`. Skip changelog for marketing assets, README promo images, and no-behavior refactors of admin/overlay code.
- When preparing a release, follow [release-preparation](.agents/skills/release-preparation/SKILL.md). Check `[Unreleased]` with `scripts/prepare-changelog.sh` in `--check-only` mode and verify both READMEs against the packages. The release workflow dates and promotes the section on main.
- For React admin layout/styling changes: compare the rendered page with a named sibling surface at desktop and narrow widths; verify actual control styling, keyboard states, error visibility and scroll reachability per `comm-relay-admin-ui`. Experimental pages use the same gate.
- If static UI changed: smoke-check overlay (transparent background, message limit) and admin forms.
- For operator changes, specify the in-app path in OpenSpec and verify the full workflow with OBS closed. For any shared action, also specify and verify the shortcut in OBS and check state updates in both directions. See the [control inventory](docs/research/operator-controls.md).
- If observable behavior changed: keep `openspec/specs/` in sync (change delta → archive or `openspec-sync-specs`).
- State clearly if a check could not be run and why.

## Cursor Cloud specific instructions

CommRelay is a **single Go binary** at runtime — no Docker or Node runtime; SQLite is embedded. Frontend builds require Node 24+. The VM needs **Go 1.27.5+** (see `go.mod`).

### Dependencies and checks

Standard commands from the repo root (documented in **Completion Checklist** above):

- Refresh modules: `go mod download`
- Tests: `go test ./...` (use `-race` when changing concurrency)
- Build: `npm ci && npm run build`, then `go build -o comm-relay ./cmd/comm-relay-server` or `go build ./...`
- **golangci-lint** v2.16.0: `golangci-lint run ./...` (install: `go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.16.0`)
- **Frontend** (React admin and static OBS surfaces): `npm ci && npm run typecheck && npm run lint` (Node 24+; config: `eslint.config.js`)

### Running the server

- Default listen address: `127.0.0.1:17877` (`server_port` in `config.json`, created on first run).
- Dev run: `task web:dev` (Air + Vite Fast Refresh; data in `var/data/`, seed with `task data:sync` from desktop `%AppData%\comm-relay` or `~/.config/comm-relay`). Plain server: `go run ./cmd/comm-relay-server -config ./var/data/config.json -web ./web`.
- Desktop: `go build -tags wails,production -o comm-relay-desktop ./cmd/comm-relay-desktop` (needs Wails + platform WebView deps); config defaults to user config dir.
- Overrides: `-addr` (listen), `-config`, `-web`, `-debug` — see `cmd/comm-relay-server/main.go`.
- For a long-lived background process in Cloud Agent VMs, use **tmux** (see system shell instructions), e.g. session `comm-relay-dev` with `go run ./cmd/comm-relay-server` or a built binary.

### Smoke / hello world

With the server running:

1. `curl -s http://127.0.0.1:17877/health` → `{"status":"ok"}`
2. Browser: `/` (admin), `/overlay` (transparent OBS Browser Source), `/dock/messages` (OBS dock)
3. WebSocket: `GET /ws` for live `message`, `overlay_settings`, and `message_deleted` events

### Gotchas

- Do not commit local `config.json` unless intentionally changing defaults for the repo.
- If port 17877 is in use, stop the other process or pass `-addr 127.0.0.1:<port>`.

<!-- agentmem:closeout:start -->
This repository is registered in agentmem as `mechastrider/comm-relay`.
Run `closeout` for `mechastrider/comm-relay` after non-trivial work (skill: `.agents/skills/closeout/SKILL.md`).
Consult `.agents/skills/agent-memory-usage/SKILL.md` for MCP usage.
<!-- agentmem:closeout:end -->
