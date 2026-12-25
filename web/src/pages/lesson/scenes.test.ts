import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { ITEMS } from "../../game/shop";
import type { Level } from "../../game/types";
import { readCourse } from "../../learn/course";
import type { Unit } from "../../learn/types";
import type { Run } from "../../model";
import { overwriteGetLocale } from "../../paraglide/runtime";
import type { Outcome } from "../../state/app.svelte";
import { FIRST, PRIZES, scenesOf } from "./scenes";
import type { Task } from "./task";
import { titleOf } from "./told";

const course = readCourse(
  JSON.parse(
    readFileSync(new URL("../../../../content/languages/it/course.json", import.meta.url), "utf8"),
  ),
);
const unit = (id: string): Unit => {
  const found = course.units.find((one) => one.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};
const level = (number: number, name: string): Level => ({ number, name, missing: 5, share: 0.5 });

const run: Run = {
  id: "",
  at: 0,
  day: "2026-12-25",
  place: "stop:it.fj.challenge",
  language: "it",
  layout: "it-linux",
  lines: ["f"],
  glue: " ",
  manner: "stop",
  score: { typed: 1, right: 1, kept: 1, time: 1, version: 1 },
  grain: 1,
};
/** An end where nothing else has happened. */
const PLAIN: Outcome = {
  run,
  points: 1,
  before: level(20, "apprentice"),
  after: level(20, "apprentice"),
  streak: { days: 5, longest: 9, today: true, pauses: 2, week: [] },
  firstToday: false,
  usual: 60,
  measured: true,
  over: false,
  pause: false,
  won: [],
  full: false,
  unrested: 0,
};
const SHOWN = { form: "neutral", level: true, unit: "words" } as const;
const titles = (outcome: Partial<Outcome>, from = unit("it.fj"), earned = 40_000) =>
  scenesOf({ ...PLAIN, ...outcome }, from, course, SHOWN, run.day, earned).map(
    ({ title }) => title,
  );

beforeAll(() => overwriteGetLocale(() => "it"));

describe("the scenes after a stop", () => {
  it("are none on an ordinary stop, nor for a new level with the same name", () => {
    expect(titles({ after: level(21, "apprentice") })).toEqual([]);
  });

  it("tell first what was opened, then the day, then what comes with the points", () => {
    const opened = course.units.find(({ group }) => group !== course.units[0]?.group);
    if (!opened) throw new Error("only one section");
    const all = titles({
      opened,
      firstToday: true,
      pause: true,
      after: level(21, "copyist"),
      won: ["party.fireworks"],
      full: true,
      unrested: 60,
    });
    expect(all.map((title) => title.split(" ").slice(0, 3).join(" "))).toEqual([
      "Si apre Riga",
      "5 giorni di",
      "Hai vinto una",
      expect.stringMatching(/^Nuovo livello/u),
      "Hai vinto un",
      "Un’ora di esercizio",
      "Riposa le mani",
    ]);
  });

  it("tell the end of the path, and which branches begin there", () => {
    const over = { ...PLAIN, over: true };
    const [scene] = scenesOf(over, unit("it.page"), course, SHOWN, run.day, 0);
    expect(scene?.title).toBe("Hai finito il percorso!");
    expect(scene?.name).toBe("Scegli un ramo");
    expect(scene?.ahead).toContain("Codice");
  });

  it("say nothing of the level to whoever has hidden it", () => {
    const after = level(21, "artisan");
    const shown = (hidden: boolean) =>
      scenesOf(
        { ...PLAIN, after },
        unit("it.fj"),
        course,
        { ...SHOWN, level: !hidden },
        run.day,
        0,
      );
    expect(shown(false)).toHaveLength(1);
    expect(shown(true)).toEqual([]);
  });

  it("send whoever is quick enough to type like this everywhere", () => {
    const [scene] = scenesOf(PLAIN, unit("it.fj"), course, SHOWN, run.day, 0, 104);
    expect(scene?.title).toBe("Scrivi così anche altrove");
    expect(scene?.name).toBe("20");
  });

  it("leave the next unit of the same section to the step where the ball lands", () => {
    expect(titles({ opened: unit("it.dk") })).toEqual([]);
  });

  it("tell of the shop once, as soon as the points buy something", () => {
    expect([299, 359, 360].map((earned) => titles({ points: 60 }, unit("it.fj"), earned))).toEqual([
      [],
      ["Puoi comprare qualcosa"],
      [],
    ]);
    expect(ITEMS).toContainEqual(expect.objectContaining(FIRST));
    expect(Math.min(...ITEMS.map(({ price = Infinity }) => price))).toBe(FIRST.price);
  });

  it("know the name of everything that can only be won", () => {
    const won = ITEMS.filter((item) => item.won).map(({ id }) => id);
    expect(Object.keys(PRIZES).toSorted()).toEqual(won.toSorted());
  });
});

const done = (today: string) =>
  scenesOf({ ...PLAIN, firstToday: true }, unit("it.fj"), course, SHOWN, today, 0)[0];

describe("the days in a row at the end of a stop", () => {
  it("count from tomorrow when today is done", () => {
    expect(done("2026-12-25")?.lead).toMatch(/^Se domani/u);
    expect(done("2026-12-25")?.ahead).toEqual(["domani", "dom", "lun"]);
  });

  it("know that midnight has passed in the middle of it", () => {
    expect(done("2026-12-26")?.lead).toMatch(/^Se finisci una tappa anche oggi, arrivi a 6/u);
    expect(done("2026-12-26")?.ahead).toEqual(["oggi", "domani", "lun"]);
  });

  it("are said by the title, and the white step says the day", () => {
    expect(done("2026-12-25")?.name).toBe("Oggi");
    expect(done("2026-12-26")?.name).toBe("Ieri");
  });
});

it("the long exercise that saves the days has said them already", () => {
  const saved = { ...run, place: "repair:2026-12-24" };
  expect(titles({ run: saved, firstToday: true })).toEqual([]);
});

it("a pause won is a step, and those that can still be won are to come", () => {
  const won = { ...PLAIN, pause: true };
  const [scene] = scenesOf(won, unit("it.fj"), course, SHOWN, run.day, 0);
  expect(scene).toMatchObject({ behind: ["1 pausa"], name: "2 pause", ahead: ["3 pause"] });
});

const titleOn = (day: string) => {
  const place = "repair:2026-12-23";
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the title reads nothing else
  const task = { place, first: false } as Task;
  return titleOf(task, { ...PLAIN, run: { ...run, place, day } }, false);
};

it("a long exercise says that it has saved the days only when it has", () => {
  expect(titleOn("2026-12-24")).toBe("Giorni salvati!");
  expect(titleOn("2026-12-25")).not.toBe("Giorni salvati!");
});
