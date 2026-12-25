import { expect, test } from "vitest";
import { DEFAULTS, type Event } from "../../model";
import { run as runOf } from "../me/fixtures";
import { copyOf, touched, until } from "./data";

const run = (id: string, at: number) => runOf({ id, at });
const erased = (before: number): Event => ({
  id: "e",
  at: before,
  day: "2026-12-25",
  kind: "erase",
  data: { before },
});

test("a day is erased to its end, but never what comes after now", () => {
  const now = new Date("2026-12-25T10:00").getTime();
  expect(until("2026-12-24", now)).toBe(new Date("2026-12-25T00:00").getTime());
  expect(until("2026-12-25", now)).toBe(now);
  // The night when the clocks change has another length.
  expect(until("2026-10-25", now)).toBe(new Date("2026-10-26T00:00").getTime());
});

test("what was erased before does not count twice", () => {
  const runs = [run("a", 10), run("b", 20), run("c", 30)];
  expect(touched(runs, [], 30)).toBe(2);
  expect(touched(runs, [erased(20), erased(5)], 30)).toBe(1);
});

test("the copy of a guest is JSON with the keys inside", async () => {
  const strokes = [{ key: "f", at: 0, hold: 80 }];
  const facts = {
    runs: [run("a", 10), run("b", 20)],
    events: [],
    exams: [],
    settings: DEFAULTS,
    texts: [{ id: "t" }],
    strokes: (id: string) => Promise.resolve(id === "a" ? strokes : []),
    textOf: (id: string) => Promise.resolve(`words of ${id}`),
  };
  const read = JSON.parse(await (await copyOf(facts)).text());
  expect(read).toMatchObject({ app: "battuta", runs: [{ id: "a" }, { id: "b" }] });
  expect(read.runs[0].keys).toEqual({ k: ["f"], t: [0], h: [80] });
  expect(read.runs[1]).not.toHaveProperty("keys");
  expect(read.texts).toEqual([{ id: "t", text: "words of t" }]);
});
