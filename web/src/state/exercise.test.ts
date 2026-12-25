import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import { dayOf } from "../game/calendar";
import { loadCourse, loadLayout } from "../learn/content";
import { courseFor } from "../learn/keyboard";
import { DEFAULTS, type Event, type Run } from "../model";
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

/** Every letter is known. */
const FAR: Event = {
  id: "s",
  at: 1,
  day: "2026-01-01",
  kind: "start",
  data: { language: "it", unit: "it.slow-pairs" },
};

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

it("asks for what the path asks, and shows sentences that nobody has met", async () => {
  const lost = { score: { version: 1, typed: 100, right: 50, kept: 100, time: 60_000 } } as const;
  app.runs = [run("stop:it.fj.challenge", lost)];
  expect((await exerciseAt("stop:it.fj.challenge"))?.stop?.needed).toBe(88);
  app.runs = [];
  app.events = [FAR];
  const unit = app.course?.units.find(({ id }) => id === "it.everyday");
  const place = `stop:${unit?.stops.find(({ kind }) => kind === "sentences")?.id ?? ""}`;
  const first = await exerciseAt(place);
  // Typed at another place, so that the seed knows nothing of it.
  app.runs = [run("stop:it.proverbs.2", { lines: first?.text.lines ?? [] })];
  const next = await exerciseAt(place);
  expect(next?.text.lines[0]).not.toBe(first?.text.lines[0]);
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
  const without = await missed();
  expect(made).toBeGreaterThan(1.5 * without);
  // The log is on the server only, and the network never answers.
  read.mockReturnValue(new Promise(() => {}));
  expect(await missed()).toBe(without);
  read.mockRestore();
});

it("saves only the day that can still be saved", async () => {
  const at = NOW - 2 * 86_400_000;
  expect(await exerciseAt("repair:2026-12-24")).toBeUndefined();
  expect(await exerciseAt("repair:undefined")).toBeUndefined();
  app.runs = [run("stop:it.fj.1", { at, day: dayOf(at) })];
  expect(await exerciseAt("repair:2026-12-24")).toMatchObject({ minutes: 10 });
  expect(await exerciseAt("repair:2026-12-23")).toBeUndefined();
});

it("opens a book where it is told, or where the person is", async () => {
  const first = await exerciseAt("book:it.pinocchio");
  expect(first).toMatchObject({ place: "book:it.pinocchio.0.0", page: { now: { share: 0 } } });
  app.runs = [run("book:it.pinocchio.0.0", { lines: first?.text.lines ?? [] })];
  const next = await exerciseAt("book:it.pinocchio");
  expect(next?.place).not.toBe(first?.place);
  expect(await exerciseAt(next?.place ?? "")).toEqual(next);
  expect(await exerciseAt("book:it.pinocchio.99999.0")).toBeUndefined();
});

const textEvent = (id: string, title: string) =>
  ({ id, at: 1, day: "2026-01-01", kind: "text", data: { id, title, author: "" } }) as const;

it("opens a text of one's own like a book", async () => {
  app.events = [textEvent("0a-1b", "Diario"), textEvent("0c", "Vuoto")];
  const line = "Oggi il cielo è chiaro e il vento muove piano le foglie del grande noce.";
  const body = Array.from({ length: 40 }, () => line).join("\n");
  const read = vi
    .spyOn(app, "textOf")
    .mockImplementation((id) => Promise.resolve(id === "0a-1b" ? body : undefined));
  const first = await exerciseAt("text:0a-1b");
  expect(first).toMatchObject({
    place: "text:0a-1b.0.0",
    language: "it",
    page: { now: { share: 0 } },
  });
  app.runs = [run("text:0a-1b.0.0", { lines: first?.text.lines ?? [] })];
  const next = await exerciseAt("text:0a-1b");
  expect(next?.place).not.toBe(first?.place);
  expect(await exerciseAt(next?.place ?? "")).toEqual(next);
  // One that is gone, and one that this browser does not have yet.
  expect(await exerciseAt("text:0d")).toBeUndefined();
  expect(await exerciseAt("text:0c")).toBeUndefined();
  read.mockRestore();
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
  // A longer one does not begin with the words that were typed a moment ago.
  expect((await exerciseAt("test:60s"))?.text.lines[0]).not.toBe(counted?.text.lines[0]);
});

it("lets the clock end a sprint, long before its text is over", async () => {
  const sprint = await exerciseAt("stop:it.sprints.1");
  expect(sprint).toMatchObject({ seconds: 60, stop: { kind: "sprint" } });
  // Forty letters a minute, before anybody has typed.
  expect(lengthOf(sprint?.text.lines ?? [])).toBeGreaterThan(3 * 40);
});

it("has something for games, code and the week", async () => {
  app.events = [FAR];
  expect(await exerciseAt("game:rain.7")).toMatchObject({
    stop: { kind: "rain" },
    text: { glue: "" },
  });
  expect(await exerciseAt("code:python")).toMatchObject({ text: { glue: "\n" } });
  expect(await exerciseAt("hard:it.2026-W52")).toMatchObject({
    place: "hard:it.2026-W52",
    minutes: 4,
  });
  expect(await exerciseAt("hard:it.2026-W51")).toBeUndefined();
  expect(await exerciseAt("hard:it.2027-W01")).toBeUndefined();
});

const at = (unit: string): Event => ({ ...FAR, data: { language: "it", unit } });

const wordsAt = async (place: string) =>
  (await exerciseAt(place))?.text.lines.flatMap((line) => line.split(" ")) ?? [];

const trained = async (pairs: string, counted = /ch|sc/gu) =>
  (await wordsAt(`pairs:it.${pairs}`)).join(" ").match(counted)?.length ?? 0;

it("trains the pairs that were asked for, wherever the person is on the path", async () => {
  for (const unit of ["it.common-100", "it.d38", "it.slow-pairs"]) {
    app.events = [at(unit)];
    expect(await trained("ch-sc"), unit).toBeGreaterThan(5);
    expect(await trained("lu-ma"), unit).toBeLessThan(4);
  }
});

it("trains pairs that no word has, or that are slow in the tests before the path has them", async () => {
  for (const unit of ["it.fj", "it.sl", "it.gh", "it.vm"]) {
    app.events = [at(unit)];
    expect(await trained("fd", /fd/gu), unit).toBeGreaterThan(5);
    expect(await trained("jk-ch", /jk/gu), unit).toBeGreaterThan(2);
    expect(await trained("jk-ch", /ch/gu), unit).toBeGreaterThan(2);
    expect(await wordsAt("words:it.perché"), unit).toContain("perché");
  }
});

it("gives all the words of a pair their turn, when they are few", async () => {
  app.events = [at("it.vm")];
  const words = await wordsAt("pairs:it.ug");
  const times = [...Map.groupBy(words, String).values()].map(({ length }) => length);
  expect(Math.max(...times), words.join(" ")).toBeLessThan(words.length / 4);
});

it("trains the words that were asked for, in sentences", async () => {
  app.events = [FAR];
  // Quick enough for a text of some sentences.
  app.runs = ["test:30s", "test:60s", "test:120s"].map((place) => run(place));
  const found = await exerciseAt("words:it.sempre-perché");
  expect(found?.place).toBe("words:it.sempre-perch%C3%A9");
  const text = found?.text.lines.join(" ").toLowerCase() ?? "";
  for (const word of ["sempre", "perché"]) expect(text.split(/[^\p{L}]+/u)).toContain(word);
  expect(await exerciseAt("words:it.")).toBeUndefined();
});

it("reads pairs with accents, and writes them without", async () => {
  app.events = [FAR];
  const pairs = ["hé", "-p", ".u"].map(encodeURIComponent).join("-");
  const found = await exerciseAt(`pairs:it.${pairs}`);
  expect(found?.place).toBe("pairs:it.h%C3%A9--p-.u");
  expect(found?.text.lines.join(" ")).toMatch(/hé/u);
  expect(await exerciseAt("pairs:it.hé--p-.u")).toEqual(found);
});

it("types another language when the place says so", async () => {
  expect(await exerciseAt("stop:en.fj.1")).toMatchObject({ language: "en" });
});

it("has nothing for what it does not know, or what others bring", async () => {
  const others = ["exam:1", "duel:abc", "race:abc", "constructor:it", "__proto__:it", ""];
  const wrong = ["stop:it.nothing.1", "book:it.none", "pairs:ch-sc", "pairs:it.", "pairs:it.%"];
  for (const place of [...others, ...wrong]) expect(await exerciseAt(place), place).toBeUndefined();
});
