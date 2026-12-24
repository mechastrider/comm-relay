// Retain scheduled sources only until they finish. Stopping them leaves the
// operator's unlocked AudioContext available for the next presentation.
const sources = new WeakMap();

export function trackSource(context, node) {
  let active = sources.get(context);
  if (!active) {
    active = new Set();
    sources.set(context, active);
  }
  active.add(node);
  node.onended = () => active.delete(node);
}

export function silenceScheduled(context) {
  const active = sources.get(context);
  if (!active) return;
  for (const node of active) node.stop();
  active.clear();
}
