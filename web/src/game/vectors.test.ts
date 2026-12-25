/**
 * The examples that the browser and the server must agree on. The results of the ones with a name
 * are worked out by hand; those made with a seed look for what nobody thought of.
 *
 * `shared/vectors/game.json` is written from here: after a change of the rules, run
 * `pnpm --filter @battuta/web exec vitest run src/game/vectors.test.ts -u`.
 *
 * `pnpm compare` asks for many more, in a folder of its own.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import type { Exam } from "../model";
import { addDays, daysBetween, mondayOf, seasonOf, weekOf } from "./calendar";
import {
  type Bought,
  boughtOn,
  chance,
  eventOf,
  examOn,
  runOf,
  shuffled,
  type Typed,
  typedOn,
} from "./fixtures";
import { earnedOf, levelOf } from "./points";
import { nameOf, rankOf, STANDINGS } from "./ranks";
import { streakOf } from "./streak";
import type { DayState, RankState, Streak } from "./types";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

const calendar = [
  ["2026-12-25", "2026-W52", "2026-12-21", "2026-4", "2026-10-01", "2026-12-31"],
  ["2026-12-28", "2026-W53", "2026-12-28", "2026-4", "2026-10-01", "2026-12-31"],
  ["2027-01-01", "2026-W53", "2026-12-28", "2027-1", "2027-01-01", "2027-03-31"],
  ["2027-01-04", "2027-W01", "2027-01-04", "2027-1", "2027-01-01", "2027-03-31"],
  ["2027-03-31", "2027-W13", "2027-03-29", "2027-1", "2027-01-01", "2027-03-31"],
  ["2027-04-01", "2027-W13", "2027-03-29", "2027-2", "2027-04-01", "2027-06-30"],
  ["2028-02-29", "2028-W09", "2028-02-28", "2028-1", "2028-01-01", "2028-03-31"],
  ["2027-09-30", "2027-W39", "2027-09-27", "2027-3", "2027-07-01", "2027-09-30"],
  // The first days of the week 1 can be in December.
  ["2024-12-30", "2025-W01", "2024-12-30", "2024-4", "2024-10-01", "2024-12-31"],
] as const;

const distances = [
  ["2026-12-25", "2026-12-25", 0],
  ["2026-12-31", "2027-01-01", 1],
  ["2028-02-28", "2028-03-01", 2],
  ["2027-03-01", "2027-02-28", -1],
  ["2026-01-01", "2027-01-01", 365],
] as const;

const levels = [
  [0, 0, "novice", 100, 0],
  [99, 0, "novice", 1, 0.99],
  [100, 1, "novice", 300, 0],
  [250, 1, "novice", 150, 0.5],
  [12_099, 10, "novice", 1, 2099 / 2100, "apprentice"],
  [12_100, 11, "apprentice", 2300, 0],
  [999_999, 99, "virtuoso", 1, 19_899 / 19_900, "master"],
  [1_000_000, 100, "master", 0, 1],
  [2_345_678, 100, "master", 0, 1],
] as const;

const spent = (day: string, minutes: number, right: number): Typed => ({
  day,
  place: "text:mine",
  typed: right + 20,
  right,
  time: minutes * MINUTE,
});

const points: [string, Typed[], number][] = [
  ["nothing typed", [], 0],
  ["one for each letter right at the first strike", [typedOn("2026-12-25", "test:60s", 93)], 93],
  [
    "exactly sixty minutes count whole",
    [spent("2026-12-25", 30, 3000), spent("2026-12-25", 30, 4000)],
    7000,
  ],
  [
    "the run that crosses the limit counts in part",
    [spent("2026-12-25", 50, 10_000), spent("2026-12-25", 20, 2000)],
    11_000,
  ],
  ["one run longer than the limit", [spent("2026-12-25", 90, 9001)], 6000],
  [
    "the best sixty minutes count, not the first ones",
    [spent("2026-12-25", 60, 3000), spent("2026-12-25", 30, 3000)],
    4500,
  ],
  [
    "every day has its own limit",
    [spent("2026-12-24", 60, 6000), spent("2026-12-25", 60, 6000)],
    12_000,
  ],
  [
    "a run without time, and one without a right letter",
    [
      { ...typedOn("2026-12-25"), typed: 1, right: 1, time: 0 },
      { ...typedOn("2026-12-25"), right: 0, time: 0 },
      spent("2026-12-25", 60, 6000),
      spent("2026-12-25", 10, 0),
    ],
    6001,
  ],
];

const STATES: Record<string, DayState> = {
  D: "done",
  P: "paused",
  R: "repaired",
  M: "missed",
  T: "today",
  L: "later",
};

interface Days {
  readonly name: string;
  /** All days are in December 2026, unless they say more. The 21st is a Monday. */
  readonly today: number | string;
  readonly runs: readonly Typed[];
  readonly events?: readonly Bought[];
  readonly days: number;
  readonly longest: number;
  readonly pauses?: number;
  readonly week: string;
  readonly repair?: readonly [day: number, days: number];
}

const dec = (day: number | string) => (typeof day === "string" ? day : `2026-12-${day}`);
const on = (...days: (number | string)[]) => days.map((day) => typedOn(dec(day)));
const hard = (day: number, subject: string, right = 95) =>
  typedOn(dec(day), `hard:${subject}`, right);
const repair = (day: number, missed: number, right = 100) =>
  typedOn(dec(day), `repair:${dec(missed)}`, right);
const pause = (day: number) => boughtOn(dec(day));

const streaks: Days[] = [
  { name: "nothing yet", today: 25, runs: [], days: 0, longest: 0, week: "MMMMTLL" },
  { name: "the first day", today: 25, runs: on(25), days: 1, longest: 1, week: "MMMMDLL" },
  {
    name: "today is not lost before it is over",
    today: 25,
    runs: on(23, 24),
    days: 2,
    longest: 2,
    week: "MMDDTLL",
  },
  {
    name: "two runs in a day are one day, in any order, and a bad one counts",
    today: 25,
    runs: [...on(25, 23, 25), typedOn(dec(24), "test:60s", 0)],
    days: 3,
    longest: 3,
    week: "MMDDDLL",
  },
  {
    name: "a missed day without pauses can be repaired the next day",
    today: 25,
    runs: on(21, 22, 23),
    days: 0,
    longest: 3,
    week: "DDDMTLL",
    repair: [24, 3],
  },
  {
    name: "a common run does not repair, and the offer stays until midnight",
    today: 25,
    runs: on(21, 22, 23, 25),
    days: 1,
    longest: 3,
    week: "DDDMDLL",
    repair: [24, 3],
  },
  {
    name: "a repair joins the two parts, whatever its result",
    today: 25,
    runs: [...on(21, 22, 23), repair(25, 24, 40)],
    days: 4,
    longest: 4,
    week: "DDDRDLL",
  },
  {
    name: "a repair typed two days later is too late",
    today: 25,
    runs: [...on(21, 22, 24), repair(25, 23)],
    days: 2,
    longest: 2,
    week: "DDMDDLL",
  },
  {
    name: "a repair of another day does not help",
    today: 25,
    runs: [...on(21, 22, 23), repair(25, 23)],
    days: 1,
    longest: 3,
    week: "DDDMDLL",
    repair: [24, 3],
  },
  {
    name: "after two missed days it starts again",
    today: 25,
    runs: on(21, 22),
    days: 0,
    longest: 2,
    week: "DDMMTLL",
  },
  {
    name: "two repairs, each on its day",
    today: 25,
    runs: [...on(21), repair(23, 22), repair(25, 24)],
    days: 3,
    longest: 3,
    week: "DRDRDLL",
  },
  {
    name: "a pause saves a missed day by itself, and does not count as a day",
    today: 25,
    runs: [hard(21, "it.home"), ...on(22, 24)],
    days: 3,
    longest: 3,
    week: "DDPDTLL",
  },
  {
    name: "two missed days spend two pauses",
    today: 25,
    runs: [hard(21, "it.home"), hard(21, "it.top"), hard(22, "it.2026-W52")],
    days: 2,
    longest: 2,
    pauses: 1,
    week: "DDPPTLL",
  },
  {
    name: "one pause for two missed days: the second can be repaired",
    today: 25,
    runs: [hard(21, "it.home"), ...on(22)],
    days: 0,
    longest: 2,
    week: "DDPMTLL",
    repair: [24, 2],
  },
  {
    name: "one pause is spent even when it is not enough",
    today: 25,
    runs: [hard(21, "it.home")],
    days: 0,
    longest: 1,
    week: "DPMMTLL",
  },
  {
    name: "a pause bought during the missed day saves it",
    today: 24,
    runs: on(22),
    events: [pause(23)],
    days: 1,
    longest: 1,
    week: "MDPTLLL",
  },
  {
    name: "a pause bought the day after does not",
    today: 24,
    runs: on(22),
    events: [pause(24)],
    days: 0,
    longest: 1,
    pauses: 1,
    week: "MDMTLLL",
    repair: [23, 1],
  },
  {
    name: "no pause is spent while there is no streak to save",
    today: 25,
    runs: on(23, 24),
    events: [pause(20)],
    days: 2,
    longest: 2,
    pauses: 1,
    week: "MMDDTLL",
  },
  {
    name: "a repair that was typed leaves the pause where it is",
    today: 25,
    runs: [hard(21, "it.home"), repair(23, 22)],
    days: 2,
    longest: 2,
    pauses: 0,
    week: "DRDPTLL",
  },
  {
    name: "a hard challenge under 95 gives nothing",
    today: 21,
    runs: [hard(21, "it.home", 94)],
    days: 1,
    longest: 1,
    week: "DLLLLLL",
  },
  {
    name: "a section gives its pause once, another language has its own",
    today: 22,
    runs: [hard(21, "it.home"), hard(22, "it.home"), hard(22, "en.home")],
    days: 2,
    longest: 2,
    pauses: 2,
    week: "DDLLLLL",
  },
  {
    name: "a week gives its pause once, whatever the language",
    today: 22,
    runs: [hard(21, "it.2026-W52"), hard(22, "en.2026-W52")],
    days: 2,
    longest: 2,
    pauses: 1,
    week: "DDLLLLL",
  },
  {
    name: "the challenge of another week gives nothing, but a run begun after midnight counts",
    today: 21,
    runs: [hard(21, "it.2026-W40"), hard(21, "it.2026-W51")],
    days: 1,
    longest: 1,
    pauses: 1,
    week: "DLLLLLL",
  },
  {
    name: "three pauses at most",
    today: 22,
    runs: ["it.home", "it.top", "it.bottom", "it.words"].map((section) => hard(21, section)),
    events: [pause(22)],
    days: 1,
    longest: 1,
    pauses: 3,
    week: "DTLLLLL",
  },
  {
    name: "a repair of something that is not a day is a common run",
    today: 25,
    runs: [...on(23, 24), typedOn(dec(25), "repair:yesterday")],
    days: 3,
    longest: 3,
    week: "MMDDDLL",
  },
  {
    name: "a day that has not come yet waits",
    today: 24,
    runs: on(23, 24, 25),
    events: [pause(25)],
    days: 2,
    longest: 2,
    week: "MMDDLLL",
  },
  {
    name: "from one year to the next",
    today: "2027-01-01",
    runs: on(27, 28, 29, 30, 31, "2027-01-01"),
    days: 6,
    longest: 6,
    week: "DDDDDLL",
  },
];

interface Tests {
  readonly name: string;
  readonly today?: string;
  readonly exams: readonly Exam[];
  readonly standing?: string;
  readonly placement?: number;
  readonly next?: readonly [name: string, speed: number, tries: string];
  readonly past?: Readonly<Record<string, string>>;
}

/** Tests of January 2027, one a day. The ones with a minus sign belong to a passage. */
const january = (...speeds: number[]) =>
  speeds.map((speed, index) =>
    examOn(addDays("2027-01-05", index), Math.abs(speed), { passage: speed < 0 }),
  );

const ranked: Tests[] = [
  { name: "no test yet", exams: [], placement: 3 },
  { name: "two tests are not enough", exams: january(40, 41), placement: 1 },
  {
    name: "the middle one of the first three",
    exams: january(80, 20, 45),
    standing: "Moderato 2",
    next: ["Moderato 3", 47, ""],
  },
  {
    name: "exactly at the threshold",
    exams: january(15, 15, 15),
    standing: "Adagio 1",
    next: ["Adagio 2", 19, ""],
  },
  {
    name: "just below it",
    exams: january(14.98, 14.98, 14.98),
    standing: "Largo 3",
    next: ["Adagio 1", 15, ""],
  },
  {
    name: "a test without enough precision does not count",
    exams: [
      ...january(28, 28),
      examOn("2027-01-07", 90, { accuracy: 91 }),
      examOn("2027-01-08", 28, { accuracy: 92 }),
      examOn("2027-01-09", 90, { accuracy: 91 }),
    ],
    standing: "Andante 1",
    next: ["Andante 2", 31, ""],
  },
  {
    name: "another language, or another keyboard, is another rank",
    exams: [
      ...january(28, 28),
      examOn("2027-01-07", 90, { language: "en" }),
      examOn("2027-01-08", 90, { layout: "us" }),
    ],
    placement: 1,
  },
  {
    name: "two tests in a row above give the next division, and the count starts again",
    exams: january(28, 28, 28, 40, 40),
    standing: "Andante 2",
    next: ["Andante 3", 35, ""],
  },
  {
    name: "two of the last three are enough",
    exams: january(28, 28, 28, 32, 20, 32),
    standing: "Andante 2",
    next: ["Andante 3", 35, ""],
  },
  {
    name: "two of the last four are not",
    exams: january(28, 28, 28, 32, 20, 20, 32),
    standing: "Andante 1",
    next: ["Andante 2", 31, "-+"],
  },
  {
    name: "from the third division only a passage counts",
    exams: january(36, 36, 36, 60, 60, 60),
    standing: "Andante 3",
    next: ["Moderato 1", 39, ""],
  },
  {
    name: "a passage is over as soon as two texts are fast enough",
    exams: january(36, 36, 36, -40, -40),
    standing: "Moderato 1",
    next: ["Moderato 2", 43, ""],
  },
  {
    name: "two above out of three open the next rank",
    exams: january(36, 36, 36, -40, -30, -39),
    standing: "Moderato 1",
    next: ["Moderato 2", 43, ""],
  },
  {
    name: "a passage starts again from nothing as soon as two texts are too slow",
    exams: january(36, 36, 36, -30, -30, -40, -30),
    standing: "Andante 3",
    next: ["Moderato 1", 39, "+-"],
  },
  {
    name: "a text of a passage counts as a test where no passage is asked",
    exams: january(-28, -28, -28, -32, -32),
    standing: "Andante 2",
    next: ["Andante 3", 35, ""],
  },
  {
    name: "slow tests never take a rank away",
    exams: january(56, 56, 56, 3, 3, 3, 3),
    standing: "Allegro 2",
    next: ["Allegro 3", 61, "--"],
  },
  { name: "nothing above the last rank", exams: january(130, 110, 120), standing: "Prestissimo" },
  {
    name: "a new season starts from the tests, and remembers the ones before",
    today: "2027-04-01",
    exams: [
      ...["2026-10-01", "2026-11-11", "2026-12-31"].map((day) => examOn(day, 20)),
      ...january(28, 28, 28, 32, 32),
      examOn("2027-04-01", 70),
    ],
    placement: 2,
    past: { "2027-1": "Andante 2", "2026-4": "Adagio 2" },
  },
  {
    name: "a season without three tests has no rank",
    today: "2027-07-01",
    exams: january(28, 28),
    placement: 3,
  },
];

const byName = (name: string) => {
  const standing = STANDINGS.find((one) => nameOf(one).replace("\u00A0", " ") === name);
  if (!standing) throw new Error(`There is no ${name}`);
  return standing;
};

const LANGUAGE = "it";
const LAYOUT = "it";

/** Facts of about six weeks, with gaps, late repairs, hard challenges and pauses. */
function seededStreak(seed: number) {
  const next = chance(seed);
  const pick = (first: string, ...others: string[]) =>
    [first, ...others][Math.floor(next() * (others.length + 1))] ?? first;
  const start = pick("2026-11-02", "2027-01-20", "2027-12-10");
  const often = 0.55 + 0.4 * next();
  const runs: Typed[] = [];
  const events: Bought[] = [];
  let day = start;
  for (let index = 0; index < 45; index++, day = addDays(day, 1)) {
    if (next() < 0.02) events.push(boughtOn(day));
    if (next() > often) continue;
    runs.push(typedOn(day, "test:60s", Math.floor(next() * 101)));
    if (next() < 0.05) runs.push(typedOn(day, `hard:it.${weekOf(day)}`, next() < 0.3 ? 94 : 95));
    if (next() < 0.03) runs.push(typedOn(day, `hard:it.${pick("home", "top")}`, 97));
    if (next() < 0.25) runs.push(typedOn(day, `repair:${addDays(day, -1)}`, 60));
  }
  return { name: `seed ${seed}`, today: addDays(start, 44), runs: shuffled(runs, next), events };
}

function seededPoints(seed: number): Typed[] {
  const next = chance(seed);
  return Array.from({ length: 12 }, () => {
    const typed = 1 + Math.floor(next() * 6000);
    return {
      day: addDays("2027-01-01", Math.floor(next() * 3)),
      place: "text:mine",
      typed,
      right: Math.floor(typed * (0.5 + next() / 2)),
      time: Math.floor(next() * 25 * MINUTE),
    };
  });
}

function seededExams(seed: number): Exam[] {
  const next = chance(seed);
  let speed = 5 + next() * 80;
  return Array.from({ length: 25 }, (_, index) => {
    speed += next() * 1.5;
    return {
      ...examOn(addDays("2026-11-20", 4 * index), 0),
      id: `${seed}-${index}`,
      speed: Math.round(50 * speed * (0.85 + 0.3 * next())) / 10,
      accuracy: 93 + Math.floor(8 * next()),
      passage: next() < 0.6,
    };
  });
}

const seeds = (count: number) => Array.from({ length: count }, (_, index) => 2027 + index);

const streakFor = (runs: readonly Typed[], events: readonly Bought[], today: string) =>
  streakOf(runs.map(runOf), events.map(eventOf), today);

const file: Record<string, unknown[]> = {
  calendar: calendar.map(([day, week, monday, id, from, to]) => ({
    day,
    week,
    monday,
    season: { id, from, to },
  })),
  distances: distances.map(([from, to, days]) => ({ from, to, days })),
  levels: levels.map(([of, number, name, missing, share, opens]) => ({
    points: of,
    want: { number, name, missing, share, ...(opens && { opens }) },
  })),
};

test("days, weeks and seasons", () => {
  for (const [day, week, monday, id, from, to] of calendar) {
    expect([weekOf(day), mondayOf(day)]).toEqual([week, monday]);
    expect(seasonOf(day)).toEqual({ id, from, to });
  }
  for (const [from, to, days] of distances) {
    expect(daysBetween(from, to)).toBe(days);
    expect(addDays(from, days)).toBe(to);
  }
});

test("levels", () => {
  for (const [of, number, name, missing, share, opens] of levels) {
    expect(levelOf(of)).toEqual({ number, name, missing, share, ...(opens && { opens }) });
  }
});

test.each(points)("points: %s", (_, runs, want) => {
  expect(earnedOf(runs.map(runOf))).toBe(want);
});

test.each(streaks)("streak: $name", (example) => {
  const { today, runs, events = [], days, longest, pauses = 0, week, repair: offer } = example;
  const monday = mondayOf(dec(today));
  const want: Streak = {
    days,
    longest,
    pauses,
    today: runs.some(({ day }) => day === dec(today)),
    week: week.split("").map((state, index) => ({
      day: addDays(monday, index),
      state: STATES[state] ?? "later",
    })),
    ...(offer && { repair: { day: dec(offer[0]), days: offer[1] } }),
  };
  expect(streakFor(runs, events, dec(today))).toEqual(want);
});

test.each(ranked)("ranks: $name", (example) => {
  const { exams, today = "2027-02-28", standing, placement = 0, next, past = {} } = example;
  const want: RankState = {
    season: seasonOf(today),
    placement,
    past: Object.entries(past).map(([season, name]) => ({ season, standing: byName(name) })),
    ...(standing && { standing: byName(standing) }),
    ...(next && {
      next: {
        standing: byName(next[0]),
        speed: next[1],
        passage: next[0].endsWith("1"),
        tries: next[2].split("").map((sign) => sign === "+"),
      },
    }),
  };
  expect(rankOf(exams, LANGUAGE, LAYOUT, today)).toEqual(want);
});

type Names<T> = readonly (readonly [name: string, facts: T])[];

function fileOf(
  dates: Record<string, unknown[]>,
  typing: Names<Typed[]>,
  facts: readonly ReturnType<typeof seededStreak>[],
  tests: readonly { name: string; today: string; exams: readonly Exam[] }[],
): string {
  const all: Record<string, unknown[]> = {
    ...dates,
    points: typing.map(([name, runs]) => ({ name, runs, want: earnedOf(runs.map(runOf)) })),
    streaks: facts.map(({ name, today, runs, events }) => ({
      name,
      today,
      runs,
      events,
      want: streakFor(runs, events, today),
    })),
    ranks: tests.map(({ name, today, exams }) => ({
      name,
      language: LANGUAGE,
      layout: LAYOUT,
      today,
      exams,
      want: rankOf(exams, LANGUAGE, LAYOUT, today),
    })),
  };
  // One example for each line, so that a change shows what it changes.
  const lists = Object.entries(all).map(
    ([name, examples]) =>
      `  ${JSON.stringify(name)}: [\n${examples.map((one) => `    ${JSON.stringify(one)}`).join(",\n")}\n  ]`,
  );
  return `{\n${lists.join(",\n")}\n}\n`;
}

const pointsOf = (seed: number) => [`seed ${seed}`, seededPoints(seed)] as const;
const examsOf = (seed: number) => ({
  name: `seed ${seed}`,
  today: "2027-03-20",
  exams: seededExams(seed),
});

test("the file has the same examples", async () => {
  const text = fileOf(
    file,
    [...points.map(([name, runs]) => [name, runs] as const), ...seeds(6).map(pointsOf)],
    [
      ...streaks.map(({ name, today, runs, events = [] }) => ({
        name,
        today: dec(today),
        runs: [...runs],
        events: [...events],
      })),
      ...seeds(8).map(seededStreak),
    ],
    [
      ...ranked.map(({ name, today = "2027-02-28", exams }) => ({ name, today, exams })),
      ...seeds(8).map(examsOf),
    ],
  );
  await expect(text).toMatchFileSnapshot("../../../shared/vectors/game.json");
});

const folder = process.env["BATTUTA_CASES"];

test.runIf(folder)("writes many more examples", { timeout: 600_000 }, () => {
  const first = Number(process.env["BATTUTA_SEED"]);
  const many = Array.from({ length: 3000 }, (_, index) => first + index);
  const days = many.map((_, index) => addDays("1999-12-01", 5 * index));
  const text = fileOf(
    {
      calendar: days.map((day) => ({
        day,
        week: weekOf(day),
        monday: mondayOf(day),
        season: seasonOf(day),
      })),
      distances: days.map((from, index) => ({ from, to: addDays(from, index), days: index })),
      levels: many.map((_, index) => index * 347).map((of) => ({ points: of, want: levelOf(of) })),
    },
    many.map(pointsOf),
    many.map(seededStreak),
    many.map(examsOf),
  );
  writeFileSync(join(folder ?? "", "game.json"), text);
});
