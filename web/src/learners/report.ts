/** What many lives have in common, as the tables of docs/research/course.md. */
import params from "../../../shared/params.json" with { type: "json" };
import { ITEMS } from "../game/shop";
import { levelOf } from "../game/points";
import { typable } from "../learn/typable";
import type { Layout, StopKind } from "../learn/types";
import type { Life, Person } from "./learner";

/** One person in a few numbers: plain JSON, so that many processes can share the work. */
export interface Facts {
  readonly person: Person;
  readonly finished: boolean;
  /** Where the path is, from 0 to 1. */
  readonly along: number;
  /** Days and hours of typing until the whole alphabet, and until the end of the path. */
  readonly alphabet?: readonly [days: number, hours: number];
  readonly end?: readonly [days: number, hours: number];
  /** Stops with one star, two and three. */
  readonly stars: readonly number[];
  /** Out of 100 texts. */
  readonly reviews: number;
  /** Tries of each challenge that was passed or tried, without the jumps. */
  readonly tries: readonly number[];
  /** Points after a week, a month, three months and a year. */
  readonly points: readonly (number | undefined)[];
  readonly level: number;
  /** Days until the first thing was bought, and until the points are enough for the dearest. */
  readonly first?: number;
  readonly dearest?: number;
  readonly exams: number;
  readonly counted: number;
  readonly ranked: boolean;
  readonly misjudged: readonly number[];
  /** How long a text lasted, for one minute promised. */
  readonly lengths: readonly (readonly [kind: StopKind, times: number])[];
  /** Out of 1,000 characters, how many are the new keys of the unit, by kind of stop. */
  readonly fresh: readonly (readonly [kind: StopKind, share: number])[];
  /** Characters that nobody had taught yet, or that the keyboard does not have. */
  readonly strange: readonly string[];
}

const PASSED = params.exam.accuracy;
const DEAREST = Math.max(...ITEMS.map(({ price }) => price ?? 0));

const middle = (values: readonly number[], share = 0.5): number | undefined =>
  values.toSorted((a, b) => a - b)[Math.min(values.length - 1, Math.floor(share * values.length))];

const shareOf = (part: number, whole: number) => Math.round((100 * part) / Math.max(whole, 1));

/** The middle of the numbers of each kind. */
function byKind(all: readonly (readonly [StopKind, number])[]): [StopKind, number][] {
  const kinds = Map.groupBy(all, ([kind]) => kind);
  return Array.from(kinds, ([kind, some]) => [kind, middle(some.map(([, one]) => one)) ?? 0]);
}

export function factsOf(life: Life, layout: Layout): Facts {
  const { person, path, runs, typed, exams, over, tries, earned, bought, misjudged } = life;
  const { units } = path.course;
  const start = runs[0]?.at ?? 0;
  const until = (section: string) => {
    const day = over.get(`${person.language}.${section}`);
    if (day === undefined) return undefined;
    const time = runs
      .filter(({ at }) => at - start < (day + 1) * 86_400_000)
      .reduce((sum, { score }) => sum + score.time, 0);
    return [day + 1, time / 3_600_000] as const;
  };
  const [alphabet, end] = [until("bottom"), path.finished ? until("texts") : undefined];
  const stars = [0, 0, 0];
  for (const unit of units)
    for (const { state, stars: won } of path.stopsOf(unit))
      if (state === "done" && won > 0) stars[won - 1] = (stars[won - 1] ?? 0) + 1;
  const keyboard = typable(layout);
  const strange = new Set<string>();
  const fresh: [StopKind, number][] = [];
  for (const { text, unit, stop } of typed) {
    const all = text.lines.join("");
    for (const one of new Set(all))
      if (one !== " " && !(unit.known.has(one) && keyboard.has(one)))
        strange.add(`${one} in ${stop.id}`);
    if (unit.keys.length === 0) continue;
    const news = Array.from(all).filter((one) => unit.keys.includes(one)).length;
    fresh.push([stop.kind, (1000 * news) / all.length]);
  }
  const first = bought[0]?.day;
  const dearest = earned.findIndex((points) => points >= DEAREST);
  return {
    person,
    finished: path.finished,
    along: path.finished ? 1 : path.unit.number / units.length,
    ...(alphabet && { alphabet }),
    ...(end && { end }),
    stars,
    reviews: (100 * runs.filter(({ place }) => place.startsWith("review:")).length) / runs.length,
    tries: Array.from(tries).flatMap(([place, times]) =>
      /^stop:.*\.challenge$/u.test(place) ? [times] : [],
    ),
    points: [7, 30, 90, 365].map((day) => earned[day - 1]),
    level: levelOf(earned.at(-1) ?? 0).number,
    ...(first !== undefined && { first: first + 1 }),
    ...(dearest >= 0 && { dearest: dearest + 1 }),
    exams: exams.length,
    counted: exams.filter(({ accuracy }) => accuracy >= PASSED).length,
    ranked: exams.filter(({ accuracy }) => accuracy >= PASSED).length >= 3,
    misjudged,
    lengths: byKind(
      typed.map(({ run, stop }) => [stop.kind, run.score.time / (stop.minutes * 60_000)]),
    ),
    fresh: byKind(fresh),
    strange: [...strange],
  };
}

const said = (value: number | undefined, digits = 0) =>
  value === undefined
    ? "-"
    : value.toLocaleString("en", { maximumFractionDigits: digits, minimumFractionDigits: digits });

const row = (cells: readonly (string | number)[]) => `| ${cells.join(" | ")} |`;

function table(
  people: readonly Facts[],
  of: "pace" | "care" | "week",
  columns: Readonly<Record<string, (some: readonly Facts[]) => string>>,
): string {
  const groups = Map.groupBy(people, ({ person }) => person[of]);
  const names = Object.keys(columns);
  return [
    row(["", "people", ...names]),
    row(["---", ...["people", ...names].map(() => "--:")]),
    ...Array.from(groups)
      .toSorted(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, some]) =>
        row([name, some.length, ...Object.values(columns).map((cell) => cell(some))]),
      ),
  ].join("\n");
}

/** The middle person of a group. */
const typical =
  (value: (one: Facts) => number | undefined, digits = 0) =>
  (people: readonly Facts[]): string =>
    said(middle(people.flatMap((one) => value(one) ?? [])), digits);

const sum = (people: readonly Facts[], value: (one: Facts) => number) =>
  people.reduce((total, one) => total + value(one), 0);

export function tablesOf(people: readonly Facts[]): string {
  const tries = people.flatMap((one) => one.tries);
  const tested = people.filter(({ exams }) => exams >= 3);
  const steps = people.flatMap(({ misjudged }) => misjudged);
  const kinds = (of: "lengths" | "fresh", digits: number) =>
    byKind(people.flatMap((one) => one[of]))
      .filter(([, value]) => value >= 0.5)
      .map(([kind, value]) => `${kind} ${said(value, digits)}`)
      .join(", ");
  return [
    table(people, "pace", {
      "finished in a year": (some) => `${some.filter(({ finished }) => finished).length}`,
      "hours to the alphabet": typical(({ alphabet }) => alphabet?.[1], 1),
      "hours to the end": typical(({ end }) => end?.[1], 1),
      "points in a week": typical(({ points }) => points[0]),
      "in a month": typical(({ points }) => points[1]),
      "in a year": typical(({ points }) => points[3]),
      "level after a year": typical(({ level }) => level),
      "day of the first thing": typical(({ first }) => first),
      "day of the dearest": typical(({ dearest }) => dearest),
    }),
    table(people, "care", {
      "one, two, three stars %": (some) => {
        const stars = [0, 1, 2].map((at) => sum(some, (one) => one.stars[at] ?? 0));
        const all = stars.reduce((a, b) => a + b, 0);
        return stars.map((count) => shareOf(count, all)).join(", ");
      },
      "reviews in 100 texts": typical(({ reviews }) => reviews, 1),
      "challenges won at once %": (some) => {
        const all = some.flatMap((one) => one.tries);
        return `${shareOf(all.filter((count) => count === 1).length, all.length)}`;
      },
      "most tries": (some) => `${Math.max(0, ...some.flatMap((one) => one.tries))}`,
      "tests that count %": (some) =>
        `${shareOf(
          sum(some, ({ counted }) => counted),
          sum(some, ({ exams }) => exams),
        )}`,
      "tested, never a rank": (some) =>
        `${some.filter(({ exams, ranked }) => exams >= 3 && !ranked).length}`,
    }),
    // Whoever can already type jumps over most of it.
    table(
      people.filter(({ person }) => !person.knows),
      "week",
      {
        "finished in a year": (some) => `${some.filter(({ finished }) => finished).length}`,
        "days to the alphabet": typical(({ alphabet }) => alphabet?.[0]),
        "days to the end": typical(({ end }) => end?.[0]),
      },
    ),
    [
      `- people: ${people.length}, finished ${people.filter(({ finished }) => finished).length}, least along ${said(Math.min(...people.map(({ along }) => along)), 2)}`,
      `- challenges that took 2, 4, 6 tries or more, %: ${[2, 4, 6].map((least) => shareOf(tries.filter((count) => count >= least).length, tries.length)).join(", ")}`,
      `- never a rank: ${tested.filter(({ ranked }) => !ranked).length} of ${tested.length}`,
      `- steps between the rank given and the real one: ${[-3, -2, -1, 0, 1, 2, 3].map((step) => `${step}: ${shareOf(steps.filter((one) => one === step).length, steps.length)}%`).join(", ")} of ${steps.length}`,
      `- how long a text lasts, for each minute promised: ${kinds("lengths", 2)}`,
      `- new keys in 1,000 characters: ${kinds("fresh", 0)}`,
      `- characters that nobody taught: ${people.flatMap(({ strange }) => strange).join(", ") || "none"}`,
    ].join("\n"),
  ].join("\n\n");
}
