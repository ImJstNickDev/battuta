import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import { dayOf } from "../game/calendar";
import { loadCourse, loadLayout } from "../learn/content";
import { courseFor } from "../learn/keyboard";
import { DEFAULTS, type Run } from "../model";
import { app } from "./app.svelte";
import { exerciseAt } from "./exercise";

const NOW = new Date(2026, 11, 25, 12).getTime();

/** Somebody who finished this place two days ago, or later. */
const run = (place: string, more: Partial<Run> = {}): Run => ({
  id: place,
  at: NOW,
  day: dayOf(NOW),
  place,
  language: "it",
  layout: "it-linux",
  lines: ["il gatto dorme"],
  glue: " ",
  manner: "stop",
  score: { version: 1, typed: 100, right: 100, kept: 100, time: 30_000 },
  grain: 1,
  ...more,
});

const lengthOf = (lines: readonly string[]) => lines.join(" ").length;

beforeEach(async () => {
  app.settings = { ...DEFAULTS, language: "it", layout: "it-linux", manner: "word" };
  app.layout = await loadLayout("it-linux");
  app.course = courseFor(await loadCourse("it"), app.layout);
  app.today = dayOf(NOW);
  app.runs = [];
  app.events = [];
});

it("finds a text for every stop, branch, challenge and hard one", async () => {
  const { course } = app;
  const branch = course?.branches.find(({ units }) => units.length > 0)?.units[0];
  const places = [
    ["stop:it.fj.1", "keys"],
    ["stop:it.fj.challenge", "challenge"],
    [`stop:${branch?.stops[0]?.id}`, branch?.stops[0]?.kind],
    ["skip:it.fj", "challenge"],
    ["skip:it.home", "challenge"],
    ["hard:it.home", "hard"],
  ] as const;
  for (const [place, kind] of places) {
    const found = await exerciseAt(place);
    expect(found, place).toMatchObject({ place, language: "it", manner: "word", stop: { kind } });
    expect(lengthOf(found?.text.lines ?? []), place).toBeGreaterThan(30);
  }
  const first = await exerciseAt("stop:it.fj.1");
  expect([...(first?.fresh ?? [])].toSorted()).toEqual(["f", "j"]);
});

it("gives another text the next time, and a longer one to whoever is faster", async () => {
  const place = "stop:it.dk.challenge";
  const first = await exerciseAt(place);
  expect((await exerciseAt(place))?.text).toEqual(first?.text);
  app.runs = [run(place)];
  const next = await exerciseAt(place);
  expect(next?.text.lines).not.toEqual(first?.text.lines);
  expect(lengthOf(next?.text.lines ?? [])).toBeGreaterThan(2 * lengthOf(first?.text.lines ?? []));
});

const missed = async () =>
  (await exerciseAt("review:it.common-400.2"))?.text.lines.join(" ").match(/al/gu)?.length ?? 0;

it("makes a review out of what went wrong", async () => {
  const text = "sala sala lana gala";
  const bad = run("stop:it.common-400.2", {
    lines: [text],
    score: { version: 1, typed: 100, right: 60, kept: 100, time: 60_000 },
  });
  app.runs = [bad];
  // Every `l` after an `a` was missed.
  const strokes = Array.from(text).flatMap((key, at) =>
    key === "l" && text[at - 1] === "a" ? ["k", key] : [key],
  );
  const read = vi
    .spyOn(app, "strokes")
    .mockResolvedValue(strokes.map((key, index) => ({ key, at: index * 100, hold: 50 })));
  const made = await missed();
  expect(read).toHaveBeenCalledWith("stop:it.common-400.2");
  read.mockRejectedValue(new Error("offline"));
  expect(made).toBeGreaterThan(1.5 * (await missed()));
  read.mockRestore();
});

it("saves only the day that can still be saved", async () => {
  const at = NOW - 2 * 86_400_000;
  expect(await exerciseAt("repair:2026-12-24")).toBeUndefined();
  app.runs = [run("stop:it.fj.1", { at, day: dayOf(at) })];
  expect(await exerciseAt("repair:2026-12-24")).toMatchObject({ minutes: 10 });
  expect(await exerciseAt("repair:2026-12-23")).toBeUndefined();
});

it("opens a book where it is told, or where the person is", async () => {
  const first = await exerciseAt("book:it.pinocchio");
  expect(first).toMatchObject({ place: "book:it.pinocchio.0.0", page: { last: false } });
  app.runs = [run("book:it.pinocchio.0.0", { lines: first?.text.lines ?? [] })];
  const next = await exerciseAt("book:it.pinocchio");
  expect(next?.place).not.toBe(first?.place);
  expect(await exerciseAt(next?.place ?? "")).toEqual(next);
  expect(await exerciseAt("book:it.pinocchio.99999.0")).toBeUndefined();
});

it("gives tests their time or their words, and the same text again", async () => {
  const timed = await exerciseAt("test:60s");
  expect(timed).toMatchObject({ seconds: 60, manner: "flow" });
  const counted = await exerciseAt("test:50w");
  expect(counted?.text.lines.join(" ").split(" ")).toHaveLength(50);
  expect(counted).not.toHaveProperty("seconds");
  app.runs = [run("test:50w", { lines: counted?.text.lines ?? [] })];
  expect((await exerciseAt("test:50w.again"))?.text.lines).toEqual(counted?.text.lines);
  expect((await exerciseAt("test:50w"))?.text.lines).not.toEqual(counted?.text.lines);
});

it("has something for games, code, pairs and the week", async () => {
  app.events = [
    {
      id: "s",
      at: 1,
      day: "2026-01-01",
      kind: "start",
      data: { language: "it", unit: "it.office" },
    },
  ];
  expect(await exerciseAt("game:rain.7")).toMatchObject({
    stop: { kind: "rain" },
    text: { glue: "" },
  });
  expect(await exerciseAt("code:python")).toMatchObject({ text: { glue: "\n" } });
  expect(await exerciseAt("pairs:it.ch-sc")).toMatchObject({ stop: { kind: "review" } });
  expect(await exerciseAt("hard:it.2026-W52")).toMatchObject({
    place: "hard:it.2026-W52",
    minutes: 4,
  });
});

it("types another language when the place says so", async () => {
  expect(await exerciseAt("stop:en.fj.1")).toMatchObject({ language: "en" });
});

it("has nothing for what it does not know, or what others bring", async () => {
  for (const place of ["stop:it.nothing.1", "exam:1", "duel:abc", "race:abc", "book:it.none", ""])
    expect(await exerciseAt(place), place).toBeUndefined();
});
