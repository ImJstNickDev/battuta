import "fake-indexeddb/auto";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { dayOf } from "../game/calendar";
import { loadCourse, loadLayout } from "../learn/content";
import { courseFor } from "../learn/keyboard";
import { DEFAULTS, type Event } from "../model";
import type { Facts, Store } from "../store/store";
import { app } from "./app.svelte";
import { exerciseAt } from "./exercise";
import { isTrained, numbersIn, recentNumbers, slowNow } from "./numbers";
import { PEOPLE, storeOf } from "./people";

const NOW = new Date(2026, 11, 25, 12).getTime();
let store: Store;
let facts: Facts;

beforeAll(async () => {
  const person = PEOPLE["twentieth"];
  if (!person) throw new Error("nobody");
  store = await storeOf(person, "it", "it-linux", NOW);
  facts = await store.read();
});

const read = vi.spyOn(app, "strokes");

beforeEach(async () => {
  read.mockReset().mockImplementation((run) => store.strokes(run));
  app.settings = { ...DEFAULTS, language: "it", layout: "it-linux" };
  app.layout = await loadLayout("it-linux");
  app.course = courseFor(await loadCourse("it"), app.layout);
  app.today = dayOf(NOW);
  app.runs = facts.runs;
  app.events = facts.events;
});

const erased = (before: number): Event => ({
  id: "e",
  at: before,
  day: dayOf(before),
  kind: "erase",
  data: { before },
});

it("leaves out what does not arrive, and asks for it again the next time", async () => {
  const [first, second, third] = facts.runs;
  if (!first || !second || !third) throw new Error("nothing typed");
  read.mockImplementation((run) =>
    run === second.id ? Promise.reject(new Error("offline")) : store.strokes(run),
  );
  const ids = async () => (await numbersIn([first, second, third])).map(({ id }) => id);
  expect(await ids()).toEqual([third.id]);
  read.mockImplementation((run) => store.strokes(run));
  expect(await ids()).toEqual([first.id, second.id, third.id]);
});

it("finds the pairs that somebody has not learnt well, and puts them in the next text", async () => {
  // `HARD` in people.ts: nearly twice as slow as the others.
  const pairs = await slowNow();
  expect(pairs.length).toBeGreaterThan(0);
  expect(["ch", "gl", "sc", "ce", "ec", "un", "br"]).toContain(pairs[0]);
  read.mockClear();
  await recentNumbers();
  expect(read, "a log is read once").not.toHaveBeenCalled();

  const place = "stop:it.slow-pairs.1";
  const count = async () => {
    const text = (await exerciseAt(place))?.text.lines.join(" ") ?? "";
    return text.split(pairs[0] ?? "").length;
  };
  const made = await count();
  app.events = [...facts.events, erased(NOW)];
  expect(await recentNumbers()).toEqual([]);
  expect(made).toBeGreaterThan(2 * (await count()));
});

it("leaves half of the slow pairs alone, unless somebody wants exercises for all", async () => {
  const some = await slowNow();
  expect(some.every(isTrained)).toBe(true);
  app.settings = { ...app.settings, compare: false };
  const all = await slowNow();
  expect(all.length).toBeGreaterThan(some.length);
  expect(all).toEqual(expect.arrayContaining([...some]));
});
