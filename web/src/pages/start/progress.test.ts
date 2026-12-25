import { expect, test } from "vitest";
import { hasBegun } from "./progress";

test("a line of the first visit is not the beginning of the path", () => {
  const lines = [{ place: "start:it" }, { place: "start:it.covered" }];
  expect(hasBegun(lines, [])).toBe(false);
  expect(hasBegun([...lines, { place: "stop:it.fj.1" }], [])).toBe(true);
  expect(hasBegun([], [{ kind: "start" }])).toBe(true);
});
