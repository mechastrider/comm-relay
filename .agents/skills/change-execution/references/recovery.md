# Recovery

Diagnose failures from the diff and evidence. Keep corrections local by
default. Batch related defects into one focused repair pass per failed gate,
rerun affected acceptance and QA and update artifacts when behavior changed.
Repeat any required independent review in a fresh context after repairs.

If the same blocker persists, stop at the affected gate with evidence,
remaining risk and the next decision needed. Changing models or workers
does not reset the repair budget. Distinguish product failures from missing
tools. Try available equivalent checks and document limitations. Leave
required evidence or independence gaps open. Never sync or archive around
a failed gate. Preserve accepted milestones for resumption.
