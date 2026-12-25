import "fake-indexeddb/auto";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { addDays, dayOf } from "../game/calendar";
import { loadCourse, loadLayout } from "../learn/content";
import { courseFor } from "../learn/keyboard";
import { DEFAULTS, type Event } from "../model";
import type { Facts, Store } from "../store/store";
import { app } from "./app.svelte";
import { exerciseAt } from "./exercise";
import { dueNow, numbersIn, recentNumbers, slowNow } from "./numbers";
import { PEOPLE, storeOf } from "./people";

const NOW = new Date(2026, 11, 25, 12).getTime();
let store: Store;
let facts: Facts;

beforeAll(async () => {
  const person = PEOPLE["sixtieth"];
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

const FAR: Event = {
  id: "far",
  at: 1,
  day: "2026-01-01",
  kind: "start",
  data: { language: "it", unit: "it.slow-pairs" },
};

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

it("reads no more logs once nobody waits for them", async () => {
  const leaving = new AbortController();
  read.mockImplementation((run) => {
    leaving.abort();
    return store.strokes(run);
  });
  const some = facts.runs.slice(3, 9);
  expect(await numbersIn(some, Number.POSITIVE_INFINITY, leaving.signal)).toHaveLength(1);
  expect(read).toHaveBeenCalledTimes(1);
});

it("finds the pairs that somebody has not learnt well, and puts them in the next text", async () => {
  app.settings = { ...app.settings, compare: false };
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

it("leaves out what was typed with the hands covered", async () => {
  const [last] = facts.runs.slice(-1);
  if (!last) throw new Error("nothing typed");
  const before = await recentNumbers();
  read.mockImplementation((run) => store.strokes(run === "covered" ? last.id : run));
  app.runs = [...facts.runs, { ...last, id: "covered", place: "start:it.covered" }];
  expect(await recentNumbers()).toEqual(before);
});

it("gives exercises on half of the slow pairs, and on the others two weeks later", async () => {
  app.settings = { ...app.settings, compare: false };
  const all = await slowNow();
  app.settings = { ...app.settings, compare: true };
  const now = await slowNow();
  app.today = addDays(app.today, 14);
  expect([...now, ...(await slowNow())].toSorted()).toEqual(all.toSorted());
});

it("begins the next stop with a letter that was not typed for weeks", async () => {
  const at = NOW - 40 * 86_400_000;
  const [first] = facts.runs;
  if (!first) throw new Error("nothing typed");
  const score = { version: 1, typed: 13, right: 13, kept: 13, time: 5_000 } as const;
  const old = { ...first, id: "old", place: "stop:it.old", at, day: dayOf(at), score };
  // The days since then have everything but the Z.
  const others = facts.runs.filter(({ lines }) => !/z/iu.test(lines.join()));
  app.runs = [{ ...old, lines: ["zoo zoo zaino"] }, ...others];
  app.events = [FAR];
  expect(await dueNow(new Set("zq"))).toEqual(["z"]);
  const next = await exerciseAt("stop:it.common-400.1");
  if (!/z/u.test(next?.text.back?.join() ?? "")) expect(next?.text.lines.join()).toMatch(/z/u);
});
