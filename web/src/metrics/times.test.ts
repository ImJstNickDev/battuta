import { expect, it } from "vitest";
import { scoreOf } from "../engine/replay";
import { randomFrom } from "../engine/typist";
import { italian, someSentences } from "./fixtures";
import { anybody, type Person, practice, slowerAt } from "./people";
import { type Numbers, numbersOf, type Sort } from "./run";
import { sumsOf } from "./sums";
import { chanceBelow, isSlowWord, recentOf, slowPairs, timesOf } from "./times";
import { keysMet } from "./keys";
import {
  alongOf,
  costOf,
  lostTime,
  mistakesOf,
  rhythmOf,
  slipsByFinger,
  specialsOf,
} from "./totals";

const drill = () => Array.from({ length: 12 }, () => "sole volo gola molo polo");

/** Somebody without any pair of their own, or with only one. */
const plain = (person: Person): Person => slowerAt(person, 1, () => true);

function week(seed: number, person: (one: Person) => Person, runs = 24): Numbers[] {
  const random = randomFrom(seed);
  const lines = () => someSentences(random, 8);
  return practice(random, person(anybody(random)), italian, lines, { runs: runs / 6 }).map(
    ({ run, strokes }) => numbersOf(run, "text", strokes),
  );
}

it("knows the normal distribution", () => {
  expect(chanceBelow(0)).toBeCloseTo(0.5, 6);
  expect(chanceBelow(1.96)).toBeCloseTo(0.975, 4);
  expect(chanceBelow(-1)).toBeCloseTo(0.158_66, 4);
});

it("sees a pair slower by two fifths, and hardly ever one that is not", () => {
  let [found, wrong, looked] = [0, 0, 0];
  const people = 30;
  for (let seed = 0; seed < people; seed++) {
    const times = timesOf(
      week(seed, (one) => slowerAt(plain(one), 1.4, (pair) => pair === "ol"), 12),
      italian,
    );
    const slow = slowPairs(times);
    if (slow.includes("ol")) found += 1;
    wrong += slow.filter((pair) => pair !== "ol").length;
    looked += times.pairs.length;
    expect(times.pairs.every(({ presses }) => presses >= 20)).toBe(true);
  }
  // About thirty presses of that pair for each person.
  expect(found / people).toBeGreaterThan(0.85);
  expect(wrong / looked).toBeLessThan(0.02);
});

it("is not fooled by a run made of the slowest pair, where slow is usual", () => {
  const random = randomFrom(4);
  const person = slowerAt(plain(anybody(random)), 1.8, (pair) => pair === "ol");
  const typed = [
    ...practice(random, person, italian, () => someSentences(random, 8), { days: 3 }),
    ...practice(random, person, italian, drill, { days: 3, from: 3 }),
  ].map(({ run, strokes }) => numbersOf(run, "practice", strokes));
  const [worst] = timesOf(typed, italian).pairs;
  expect(worst?.pair).toBe("ol");
  expect(worst?.times).toBeGreaterThan(1.5);
});

it("tells a slow letter from a slow pair", () => {
  const letter = timesOf(
    week(8, (one) => slowerAt(plain(one), 1.8, (on) => on[1] === "c")),
    italian,
  );
  expect(letter.letters[0]).toMatchObject({ letter: "c" });
  expect(letter.letters[0]?.everywhere).toBeGreaterThan(0.95);
  const pair = timesOf(
    week(8, (one) => slowerAt(plain(one), 2.5, (on) => on === "ic")),
    italian,
  );
  expect(pair.pairs[0]?.pair).toBe("ic");
  expect(pair.letters.find((one) => one.letter === "c")?.everywhere).toBeLessThan(0.5);
});

it("adds up: months give the same answers as their runs", () => {
  const runs = week(5, (one) => slowerAt(one, 1.9, (pair) => pair === "er"));
  const months = sumsOf(runs);
  expect(months).toHaveLength(1);
  const [one, other] = [lostTime(runs), lostTime(months)];
  expect(other?.starts).toBeCloseTo(one?.starts ?? 0, 6);
  expect(other?.mistakes).toBeCloseTo(one?.mistakes ?? 0, 6);
  expect(mistakesOf(months, italian)).toEqual(mistakesOf(runs, italian));
  const [exact, summed] = [timesOf(runs, italian), timesOf(months, italian)];
  expect(summed.pairs[0]?.pair).toBe(exact.pairs[0]?.pair);
  expect(summed.pairs[0]?.times).toBeCloseTo(exact.pairs[0]?.times ?? 0, 1);
  expect(sumsOf(months)[0]).toMatchObject({ typed: months[0]?.typed, lost: months[0]?.lost });
});

it("does not count the minutes of runs that cannot say where time goes", () => {
  const runs = week(5, (one) => one);
  // A page of digits has no letter inside a word, so it has no pace.
  const bare = runs.map((one): Numbers => {
    const { lost, ...digits } = one;
    return lost ? Object.assign(digits, { pace: 0, pairs: [], spread: [0, 0, 0] as const }) : one;
  });
  const months = sumsOf([...runs, ...bare]);
  expect(lostTime(months)?.mistakes).toBeCloseTo(lostTime(runs)?.mistakes ?? 0, 6);
  expect(rhythmOf(months)?.overlap).toBe(rhythmOf(runs)?.overlap);
  expect(timesOf([], italian)).toMatchObject({ pace: 0, pairs: [], measured: 0 });
});

it("leaves out other keyboards, old runs and games", () => {
  const runs = week(6, (one) => one);
  const [first, ...rest] = runs;
  const last = rest.at(-1);
  if (!first || !last) throw new Error("no runs");
  const many = Array.from({ length: 5 }, () => rest).flat();
  const recent = recentOf([...many, { ...last, layout: "us" }], "it-linux");
  expect(recent.length).toBeLessThan(runs.length + 8);
  expect(recent.every(({ layout }) => layout === "it-linux")).toBe(true);
  expect(recent.at(-1)?.at).toBe(last.at);
  const game: Sort = "paced";
  expect(timesOf([{ ...first, sort: game }], italian).pairs).toEqual([]);
  expect(lostTime([{ ...first, sort: game }])).toBeUndefined();
});

it("keeps fingers and special keys apart, and is silent when there are too few", () => {
  const runs = week(9, (one) => ({ ...one, shift: 3 }));
  const { shift, accents, altGr, dead, marks } = specialsOf(runs, italian);
  expect(shift?.times).toBeGreaterThan(3);
  expect(marks?.times).toBeLessThan(2.5);
  expect(accents?.strikes).toBeGreaterThan(20);
  // Sentences without these: nothing to say, not a zero.
  expect([altGr, dead]).toEqual([undefined, undefined]);
  expect(specialsOf(runs.slice(0, 1), italian).shift).toMatchObject({ certain: false });
  expect(specialsOf(runs.slice(0, 1), italian).shift?.times).toBeUndefined();
  const fingers = slipsByFinger(runs, italian);
  expect(fingers.get(3)?.certain).toBe(true);
  expect([...fingers.values()].reduce((sum, { strikes }) => sum + strikes, 0)).toBe(
    runs.reduce((sum, { typed }) => sum + typed, 0),
  );
});

it("calls a neighbour only a key that touches the right one", () => {
  const [run] = week(1, (one) => one);
  if (!run) throw new Error("no run");
  const kindsOf = (wanted: string, typed: string) =>
    mistakesOf(
      [{ ...run, mistakes: { ...run.mistakes, ...nothing }, wrong: [[wanted, typed, 3]] }],
      italian,
    ).kinds.map(({ kind }) => kind);
  for (const near of "awzxde") expect([near, kindsOf("s", near)]).toEqual([near, ["neighbour"]]);
  for (const far of "qcrfl ") expect([far, kindsOf("s", far)]).toEqual([far, ["key"]]);
});
const nothing = { key: 0, skipped: 0, added: 0, doubled: 0, swapped: 0, capital: 0 };

it("tells rhythm only from a fine clock, and overlap only to whoever is quick", () => {
  const quick = week(2, (one) => ({ ...one, pace: 150, spread: 0.35, slips: 0.01 }));
  const rhythm = rhythmOf(quick);
  // A tenth of a normal distribution is above 1.28 deviations, and pairs differ a little too.
  expect(rhythm?.spread).toBeGreaterThan(Math.exp(1.28 * 0.35));
  expect(rhythm?.spread).toBeLessThan(2);
  expect(rhythm?.overlap).toBeGreaterThan(0.05);
  expect(rhythmOf(week(2, (one) => ({ ...one, pace: 500 })))?.overlap).toBeUndefined();
  const coarse = quick.map((one): Numbers => {
    const { touch, ...rest } = one;
    return touch ? rest : one;
  });
  expect(rhythmOf(coarse)).toBeUndefined();
});

it("finds the words that are slow beyond their letters, and no other", () => {
  const words = new Map([
    ["sempre", 1.6],
    ["quando", 1.6],
  ]);
  let [found, met, wrong] = [0, 0, 0];
  for (let seed = 0; seed < 12; seed++) {
    const all = timesOf(
      week(seed, (one) => ({ ...one, words })),
      italian,
    ).words;
    const slow = all.filter(isSlowWord).map(({ word }) => word);
    met += all.filter(({ word }) => words.has(word)).length;
    found += slow.filter((word) => words.has(word)).length;
    wrong += slow.filter((word) => !words.has(word)).length;
    expect(all.every(({ presses }) => presses >= 4)).toBe(true);
  }
  expect(met).toBeGreaterThan(8);
  expect(found / met).toBeGreaterThan(0.85);
  expect(wrong).toBe(0);
});

it("does not call a word slow because of one pair, which has its own page", () => {
  const { words, pairs } = timesOf(
    week(3, (one) => slowerAt(plain(one), 1.8, (pair) => pair === "ch")),
    italian,
  );
  expect(pairs[0]?.pair).toBe("ch");
  expect(words.some(({ word }) => word === "che")).toBe(true);
  expect(words.filter(isSlowWord)).toEqual([]);
});

it("sees who slows down before the end of a text, and nobody else", () => {
  const tired = (seed: number, times: number) =>
    alongOf(week(seed, (one) => ({ ...one, tired: times })))?.change;
  const seeds = [0, 1, 2, 3, 4, 5];
  expect(seeds.map((seed) => tired(seed, 1.25))).toEqual(seeds.map(() => "slower"));
  expect(seeds.map((seed) => tired(seed, 1))).toEqual(seeds.map(() => undefined));
  const drills = week(1, (one) => one).map((one): Numbers =>
    Object.assign(one, { sort: "practice" }),
  );
  expect(alongOf(drills)).toBeUndefined();
});

it("says what a mistake takes away", () => {
  const text = "il gatto dorme sul divano";
  // A key every tenth of a second. After the wrong one it takes a second to strike the right one.
  let at = 0;
  const strokes = Array.from("il gsatto dorme sul divano", (key, index) => {
    at += index === 5 ? 1000 : 100;
    return { key, at, hold: 60 };
  });
  const score = scoreOf(text, "stop", strokes);
  const own = { id: "", at: 0, day: "2026-01-01", layout: "it-linux", lines: [text], grain: 1 };
  const one = numbersOf({ ...own, glue: " ", manner: "stop", score }, "text", strokes);
  const runs = Array.from({ length: 20 }, () => one);
  expect(costOf(runs)).toEqual({ ms: 1000, letters: 10 });
  expect(costOf(sumsOf(runs))?.ms).toBeCloseTo(1000, 6);
  expect(costOf(runs.slice(1))).toBeUndefined();
});

it("finds the slow key, the slow hand and the slow row", () => {
  const runs = week(8, (one) => slowerAt(plain(one), 1.8, (on) => on[1] === "c"));
  const times = timesOf(runs, italian);
  const keys = keysMet(runs, italian, times);
  const [reach] = italian("c");
  const slow = keys.find(({ row, lane }) => row === reach?.row && lane === reach.lane);
  expect(slow?.time).toMatchObject({ slow: true });
  expect(slow?.time?.times).toBeCloseTo(times.letters[0]?.times ?? 0, 6);
  expect(keys.filter(({ time, row }) => time?.slow && row < 3)).toEqual([]);
  // Whatever is typed with a key is counted there: `c`, `C`.
  const strikes = runs.flatMap(({ letters }) => letters.filter(([on]) => /^c$/iu.test(on)));
  expect(slow?.strikes).toBe(strikes.reduce((sum, [, met]) => sum + met, 0));

  const left = timesOf(
    week(8, (one) => slowerAt(plain(one), 1.4, (on) => (italian(on[1] ?? "")[0]?.finger ?? 9) < 5)),
    italian,
  );
  const takes = (side: number) => left.hands.find(({ hand }) => hand === side)?.times ?? 0;
  expect(takes(0) / takes(1)).toBeGreaterThan(1.2);
  const up = timesOf(
    week(8, (one) => slowerAt(plain(one), 1.4, (on) => italian(on[1] ?? "")[0]?.row === 1)),
    italian,
  );
  expect(up.rows.toSorted((a, b) => b.times - a.times)[0]?.row).toBe(1);
});

it("names the key that is struck instead of the right one, after three times", () => {
  const [run] = week(1, (one) => one);
  if (!run) throw new Error("nobody typed");
  const wrong = [
    ["e", "w", 2],
    ["E", "w", 1],
    ["e", "r", 2],
    ["o", "i", 2],
  ] as const;
  const keys = keysMet([{ ...run, wrong }], italian, timesOf([run], italian));
  expect(keys.flatMap(({ instead }) => instead ?? [])).toEqual([{ typed: "w", times: 3 }]);
});
