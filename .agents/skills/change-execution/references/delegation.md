# Deciding whether to delegate

Default to local execution. Delegate only when authorized and the outcome can
be specified and checked independently. Identify a concrete benefit first.

| Benefit | Example |
|---|---|
| Shorter critical path | Investigate independent subsystems concurrently |
| Context isolation | Reduce extensive logs or browser traces to reproducible evidence |
| Independent judgment | Review a migration after QA without the implementer's reasoning |
| Measured savings | Repeat a bounded transformation with a cheaper approved model |

Keep coupled work local when another agent would repeat discovery, need most
of the conversation or create substantial integration work. Prefer concurrent
tool calls for simple checks. Tier, file count and task count alone never
justify extra implementers.

Give each delegate a bounded outcome, relevant paths and decisions, baseline,
allowed changes and fallout, non-goals, acceptance commands, evidence format
and stopping condition. Use ignored .agent-orchestration/tasks/ for optional
temporary packets. Keep durable decisions in project artifacts.

Allow one writer per working tree, including the owner. Parallel writes require
isolated trees, independent scopes and an integration plan. Keep readers on
stable inputs. No nested delegation or worker edits to durable checkboxes.
The owner checks the entire diff, integrates changes and reruns decisive checks.
Validate reported facts at their sources. A summary alone cannot close a task.
