# Profile QA

Execute the QA artifact resolved by the schema and project, rather than
inventing scenarios after implementation. When the schema has no dedicated QA
artifact, use the brief's acceptance and project verification plan.

| Profile | Gate emphasis |
|---|---|
| library | Public examples, runtime/version matrix, source or binary compatibility, packaging dry run |
| service | Contract/integration tests, migrations and rollback, authorization, reliability and observability probes |
| web | Browser scenarios, roles/fixtures, responsive/accessibility/error states |
| desktop | Supported OS matrix, install/upgrade, filesystem/IPC/platform integration, packaged-app smoke |
| mobile | Device/OS matrix, lifecycle/background/offline, permissions/deep links, upgrade smoke |
| mixed | Per-deployable gates plus end-to-end contract checks across their boundary |

For trivial Tier 1 edits use focused checks unless the project requires more.
Otherwise run applicable suites at milestones and completion. Avoid repeating
them per minor edit unless the build or test harness changes. Record scenario
results, fixtures, platforms and missing evidence. Critical/P0 failures block
review. Fix and rerun happy-path failures. Partial is permitted only for
documented non-blocking tooling or matrix gaps. Validate active change
artifacts and delta specs before final review.
