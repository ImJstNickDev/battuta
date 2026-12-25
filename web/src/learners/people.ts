/** Who they are: the same number gives the same person. */
import { pick, randomFrom } from "../engine/typist";
import type { Person } from "./learner";

/** Words a minute at the beginning and after a very long time, and the hours that lead halfway. */
const PACES = {
  "very slow": { start: 4, best: 24, half: 50 },
  slow: { start: 6, best: 34, half: 45 },
  typical: { start: 8, best: 48, half: 41 },
  quick: { start: 11, best: 72, half: 32 },
  "types already": { start: 45, best: 62, half: 40, knows: true },
  "very fast": { start: 75, best: 95, half: 60, knows: true },
} as const;

/** Letters wrong at the first strike, out of 100. Most people miss three or four. */
const CARES = [
  ["precise", 1.2],
  ["normal", 3],
  ["normal", 3],
  ["normal", 3],
  ["careless", 5.5],
  ["careless", 5.5],
  ["very careless", 9],
] as const;

/** Minutes from Monday to Sunday. */
const WEEKS = {
  "5 minutes a day": [5, 5, 5, 5, 5, 5, 5],
  "15 minutes a day": [15, 15, 15, 15, 15, 15, 15],
  "40 minutes a day": [40, 40, 40, 40, 40, 40, 40],
  "12 minutes on working days": [12, 12, 12, 12, 12, 0, 0],
  "20 minutes, three days a week": [20, 0, 20, 0, 20, 0, 0],
  "45 minutes on Sundays": [0, 0, 0, 0, 0, 0, 45],
} as const;

/** Sometimes it is the whole hand. */
const WEAK = [[0], [1], [2], [7], [8], [9], [0, 1, 2, 3, 4], [5, 6, 7, 8, 9]] as const;

const KEYBOARDS = {
  it: ["it-windows", "it-linux", "it-mac", "it-windows", "us", "us-intl-windows"],
  en: ["us", "uk-windows", "us", "us-mac", "uk-mac", "it-windows"],
} as const;

const PACE_NAMES = ["very slow", "slow", "typical", "quick", "types already", "very fast"] as const;
const WEEK_NAMES = [
  "5 minutes a day",
  "15 minutes a day",
  "40 minutes a day",
  "12 minutes on working days",
  "20 minutes, three days a week",
  "45 minutes on Sundays",
] as const;

export function personFrom(number: number): Person {
  const random = randomFrom(number * 7919 + 1);
  const pace = pick(random, PACE_NAMES);
  const [care, slips] = pick(random, CARES);
  const week = pick(random, WEEK_NAMES);
  const language = pick(random, ["it", "en"] as const);
  const fromPace: Pick<Person, "start" | "best" | "half" | "knows"> = PACES[pace];
  return {
    pace,
    care,
    week,
    language,
    keyboard: pick(random, KEYBOARDS[language]),
    ...fromPace,
    slips,
    ...(random() < 0.15 && { weak: pick(random, WEAK) }),
    minutes: WEEKS[week],
    away: pick(random, [0, 5, 15, 30]),
    skips: fromPace.knows === true || random() < 0.2,
    nerves: pick(random, [1, 1, 1.2, 1.5]),
  };
}

/**
 * Half an hour a day for somebody whom exercises on slow pairs help so much that the page is sure of
 * it whatever the texts are: twelve lives out of twelve after four months.
 */
export const HELPED: Person = {
  ...personFrom(0),
  language: "it",
  keyboard: "it-windows",
  start: 45,
  best: 62,
  half: 40,
  knows: true,
  slips: 3,
  weak: [],
  minutes: Array.from({ length: 7 }, () => 30),
  away: 0,
  skips: true,
  nerves: 1,
  cured: { strikes: 30, days: 5 },
};
