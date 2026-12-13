// Settings are plain JSON. Lists are indivisible: merging by index could
// apply an edit to a different item after an external reorder.
export function mergeEdits<T>(
  base: T,
  draft: T,
  latest: T,
  conflict: string,
): T {
  const before = JSON.stringify(base);
  const local = JSON.stringify(draft);
  const remote = JSON.stringify(latest);
  if (local === before || local === remote) return latest;
  if (remote === before) return draft;
  const object = (v: unknown) =>
    !!v && typeof v === "object" && !Array.isArray(v);
  if (!object(base) || !object(draft) || !object(latest))
    throw new Error(conflict);
  const merged = { ...latest };
  for (const key of Object.keys(draft as object) as (keyof T)[]) {
    merged[key] = mergeEdits(base[key], draft[key], latest[key], conflict);
  }
  return merged;
}
