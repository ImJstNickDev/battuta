import { expect, test, vi } from "vitest";
import { hasBegun, keep, kept, passOn } from "./progress";

test("a line of the first visit is not the beginning of the path", () => {
  const lines = [{ place: "start:it" }, { place: "start:it.covered" }];
  expect(hasBegun(lines, [])).toBe(false);
  expect(hasBegun([...lines, { place: "stop:it.fj.1" }], [])).toBe(true);
  expect(hasBegun([], [{ kind: "start" }])).toBe(true);
});

test("the answers of a guest go to the account that they open, and to nobody else", () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
  });
  const reached = { place: "ready", skip: true } as const;
  keep("guest", reached);
  passOn("7", true);
  expect(kept("7", false)).toEqual(reached);
  expect(kept("guest", false).place).toBe("language");
  keep("guest", reached);
  passOn("8", false);
  expect(kept("8", false).place).toBe("language");
  expect(kept("guest", false).place).toBe("language");
  vi.unstubAllGlobals();
});
