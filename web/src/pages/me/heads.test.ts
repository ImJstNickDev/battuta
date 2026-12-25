import { expect, test } from "vitest";
import { italian } from "../../metrics/fixtures";
import { keysOf } from "./facts";
import { headOf } from "./heads";

const fingers = (count: number) => {
  const keys = keysOf([], italian);
  const times = { presses: 100, times: 1, sure: 0, ms: 200 };
  const used = Array.from({ length: count }, (_, finger) => ({ finger, ...times }));
  return headOf("fingers", {
    runs: [],
    keys: { ...keys, times: { ...keys.times, fingers: used } },
  });
};

test("whoever has used two fingers is not told about the others", () => {
  expect(fingers(1).early).toBe(true);
  expect(fingers(2).title).toMatch(/\b2\b/);
  expect(fingers(8).title).not.toMatch(/\d/);
});
