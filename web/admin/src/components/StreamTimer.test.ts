import { expect, test } from "vitest";
import {
  clock,
  normalizedMinutes,
  remaining,
} from "../../../shared/stream-time";

test("stream timer changes emphasis at inclusive boundaries and continues past zero", () => {
  const end = "2026-12-13T23:59:00Z";
  const at = (seconds: number) =>
    remaining(end, Date.parse(end) - seconds * 1000);
  for (const [seconds, level] of [
    [1801, "quiet"],
    [1800, "yellow"],
    [901, "yellow"],
    [900, "orange"],
    [301, "orange"],
    [300, "red"],
    [1, "red"],
    [0, "expired"],
    [-1, "expired"],
  ] as const)
    expect(at(seconds).level).toBe(level);
  expect(at(-0.5).text).toBe("00:00:00");
  expect(at(-452).text).toBe("−00:07:32");
  expect(at(900 - 452).text).toBe("00:07:28");
  expect(clock(360000)).toBe("100:00:00");
});

test("duration entry rounds to a positive five-minute increment", () => {
  expect(
    ["", "-5", "0", "1", "12", "13", "22.5", "1e90"].map(normalizedMinutes),
  ).toEqual([0, 0, 0, 5, 10, 15, 25, 0]);
});
