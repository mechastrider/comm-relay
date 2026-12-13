import { expect, test } from "vitest";
import { mergeEdits } from "./mergeEdits";

test("AI settings preserve concurrent edits inside one group", () => {
  const limits = { lifetime: 10, capacity: 20 };
  const draft = { ...limits, capacity: 30 };
  const live = { ...limits, lifetime: 40 };
  expect(mergeEdits(limits, draft, live, "conflict")).toEqual({
    lifetime: 40,
    capacity: 30,
  });
  expect(live.capacity).toBe(20);
  expect(mergeEdits(limits, draft, draft, "conflict")).toEqual(draft);
  expect(() =>
    mergeEdits(limits, draft, { ...live, capacity: 99 }, "conflict"),
  ).toThrow("conflict");
});

test("reordered lists cannot silently move an edit to another entry", () => {
  expect(() =>
    mergeEdits(["a", "b"], ["a", "c"], ["b", "a"], "conflict"),
  ).toThrow("conflict");
});
