import { expect, test } from "vitest";
import { levelOf } from "../../game/points";
import { ITEMS } from "../../game/shop";
import { DEFAULTS, type Run } from "../../model";
import { goodsOf, newsOf, type Person, shareOf } from "./goods";
import { paceTo } from "./pace";
import { standOf, topOf } from "./stand";

const person = (change: Partial<Person> = {}, balance = 1000, owned: string[] = []): Person => ({
  settings: DEFAULTS,
  wallet: { earned: balance, spent: 0, balance, owned: new Set(owned) },
  streak: { days: 0, longest: 0, today: false, pauses: 0, week: [] },
  level: levelOf(balance),
  today: "2027-02-10",
  ...change,
});

const statesOf = (...asked: Parameters<typeof goodsOf>) =>
  Object.fromEntries(goodsOf(...asked).map(({ id, state }) => [id, state]));

test("every thing of the shop has a name, and stands on one step", () => {
  const slots = [...new Set(ITEMS.map(({ slot }) => slot))].filter((slot) => slot !== "pause");
  const goods = slots.flatMap((slot) => goodsOf(slot, person()));
  expect(goods.filter(({ name, id }) => name === id)).toEqual([]);
  expect(goods.filter(({ item }) => item)).toHaveLength(ITEMS.length - 1);
});

test("a thing is worn, owned, for sale, too dear, to win, or out of season", () => {
  const states = statesOf(
    "ball",
    person({ settings: { ...DEFAULTS, ball: "ball.lemon" } }, 1000, ["ball.lemon", "ball.moon"]),
  );
  expect(states).toMatchObject({
    plain: "yours",
    "ball.lemon": "worn",
    "ball.moon": "yours",
    "ball.button": "open",
    "ball.planet": "far",
    "ball.gold": "prize",
    "ball.melon": "season",
  });
});

test("what no points can buy stands above what they can", () => {
  const states = goodsOf("ball", person()).map(({ state }) => state);
  const top = states.findIndex((state) => state === "prize" || state === "season");
  expect(states.slice(top)).not.toContain("open");
  expect(states.slice(top)).not.toContain("far");
});

const pausesOf = (pauses: number) =>
  Object.values(statesOf("pause", person({ streak: { ...person().streak, pauses } }, 5000)));

test("how much of the way is behind, where it can be counted", () => {
  const someone = person({ streak: { ...person().streak, longest: 15 } }, 700);
  const shares = Object.fromEntries(
    goodsOf("ball", someone).map((good) => [good.id, shareOf(good, someone)]),
  );
  expect(shares).toMatchObject({ "ball.planet": 0.035, "ball.moon": 0.25 });
  expect(shares["ball.gold"]).toBeCloseTo(someone.level.number / 100);
  // For sale already, out of season, or a rank.
  for (const id of ["ball.lemon", "ball.melon", "ball.sun"]) expect(shares[id]).toBeUndefined();
});

test("pauses are bought one after the other, up to three", () => {
  expect(pausesOf(0)).toEqual(["open", "after", "after"]);
  expect(pausesOf(2)).toEqual(["yours", "yours", "open"]);
  expect(pausesOf(3)).toEqual(["yours", "yours", "yours"]);
});

test("what was won is new until the shop has shown it", () => {
  const owned = new Set(["ball.lemon", "ball.moon", "voice.bells"]);
  expect(newsOf(owned, ["ball.moon"]).map(({ id }) => id)).toEqual(["voice.bells"]);
});

const run = (day: string, right: number): Run => ({
  id: day,
  at: 0,
  day,
  place: "stop:en.fj.1",
  language: "en",
  layout: "us",
  lines: [],
  glue: " ",
  manner: "stop",
  score: { version: 1, typed: right, right, kept: right, time: 60_000 },
  grain: 1,
});

test("the time that some points take follows from the last weeks", () => {
  const today = "2027-02-10";
  expect(paceTo(100, [], today)).toBeUndefined();
  // Half a year ago is too long ago to tell.
  expect(paceTo(100, [run("2026-08-01", 200)], today)).toBeUndefined();

  // Two stops of 100 letters, on one day out of two.
  const days = ["2027-02-03", "2027-02-05", "2027-02-07", "2027-02-09"];
  const runs = days.flatMap((day) => [run(day, 100), run(day, 100)]);
  expect(paceTo(1, runs, today)).toEqual({ unit: "stops", count: 1 });
  expect(paceTo(340, runs, today)).toEqual({ unit: "stops", count: 4 });
  expect(paceTo(1000, runs, today)).toEqual({ unit: "days", count: 10 });
  expect(paceTo(3000, runs, today)).toEqual({ unit: "weeks", count: 4 });
  expect(paceTo(12_000, runs, today)).toEqual({ unit: "months", count: 4 });
});

test("the ball stands in the middle of every white step, the last one too", () => {
  const stage = { width: 1440, height: 828, margin: 63, d: 1.11 };
  for (const here of [0, 5, 13]) {
    const steps = standOf(14, here, stage, 114);
    const [left] = topOf({ ...steps[here]!, middle: 0 });
    expect(topOf(steps[here]!)[0] - left).toBeCloseTo(steps[here]!.width / 2);
  }
});

test.each([
  [1440, 828, 1.11, 0],
  [1440, 828, 0.84, 0.12],
  [390, 420, 0.72, 0],
  [320, 416, 0.72, 0],
])("the steps rise and stay in a window of %i by %i", (width, height, d, spaced) => {
  const stage = { width, height, margin: Math.max(20, 0.044 * width), d, spaced };
  for (const count of [3, 14])
    for (let here = 0; here < count; here++) {
      const steps = standOf(count, here, stage, 114);
      const heights = steps.map((step) => step.height);
      expect(heights).toEqual(heights.toSorted((a, b) => a - b));
      expect(heights[0]).toBeGreaterThan(0);
      expect(heights.at(-1)).toBeLessThan(height);
    }
});
