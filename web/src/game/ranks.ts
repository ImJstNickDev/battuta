/** How fast somebody writes: ranks, divisions, seasons. They come only from official tests. */
import params from "../../../shared/params.json";
import { type Exam, LETTERS_IN_A_WORD } from "../model";
import { seasonOf } from "./calendar";
import type { RankState, Standing } from "./types";

const { exam: rules, ranks } = params;

/** All the places among the ranks, from the lowest. */
export const STANDINGS: readonly Standing[] = ranks.flatMap(({ speeds }, rank) =>
  speeds.map((_, division) => ({ rank, division })),
);

/** Its index among them. */
export const placeOf = ({ rank, division }: Standing): number =>
  STANDINGS.findIndex((one) => one.rank === rank && one.division === division);

/** Words a minute that a place asks for. */
export const speedOf = ({ rank, division }: Standing): number => ranks[rank]?.speeds[division] ?? 0;

/** `Largo 1`, `Largo 2`, `Largo 3`, then `Adagio 1`. The last rank has no divisions. */
export function nameOf({ rank, division }: Standing): string {
  const { name = "", speeds = [] } = ranks[rank] ?? {};
  return speeds.length > 1 ? `${name}\u00A0${division + 1}` : name;
}

const reaches = (speed: number, standing: Standing) =>
  speed >= speedOf(standing) * LETTERS_IN_A_WORD;

/** Where the tests of one season lead, as an index of `STANDINGS`, and those that still count. */
function climb(exams: readonly Exam[]): { at: number; tries: boolean[] } | undefined {
  if (exams.length < rules.placement) return undefined;
  const first = exams.slice(0, rules.placement).map(({ speed }) => speed);
  const middle = first.toSorted((a, b) => a - b)[Math.floor(first.length / 2)] ?? 0;
  let at = STANDINGS.findLastIndex((standing) => reaches(middle, standing));
  let tries: boolean[] = [];
  for (const { speed, passage } of exams.slice(rules.placement)) {
    const next = STANDINGS[at + 1];
    if (!next) break;
    const opens = next.division === 0;
    if (opens && !passage) continue;
    tries.push(reaches(speed, next));
    const won = tries.filter(Boolean).length;
    if (won >= rules.needed) {
      at += 1;
      tries = [];
    } else if (opens && tries.length - won > rules.window - rules.needed) {
      // The texts that are left could not be enough: nobody has to type them.
      tries = [];
    } else if (tries.length === rules.window) {
      tries.shift();
    }
  }
  return { at, tries };
}

export function rankOf(
  exams: readonly Exam[],
  language: string,
  layout: string,
  today: string,
): RankState {
  const season = seasonOf(today);
  const valid = exams
    .filter(
      (exam) =>
        exam.language === language && exam.layout === layout && exam.accuracy >= rules.accuracy,
    )
    .toSorted((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const seasons = Map.groupBy(valid, ({ day }) => seasonOf(day).id);
  const past = [...seasons]
    .filter(([id]) => id < season.id)
    .toSorted(([a], [b]) => (a < b ? 1 : -1))
    .flatMap(([id, tests]) => {
      const standing = STANDINGS[climb(tests)?.at ?? -1];
      return standing ? [{ season: id, standing }] : [];
    });

  const tests = seasons.get(season.id) ?? [];
  const placement = Math.max(0, rules.placement - tests.length);
  const now = climb(tests);
  const standing = STANDINGS[now?.at ?? -1];
  const next = now && STANDINGS[now.at + 1];
  return {
    season,
    placement,
    past,
    ...(standing && { standing }),
    ...(next && {
      next: {
        standing: next,
        speed: speedOf(next),
        passage: next.division === 0,
        tries: now.tries,
      },
    }),
  };
}

/** One for each pair of language and keyboard with at least one official test. */
export const ranksOf = (exams: readonly Exam[], today: string): RankState[] =>
  [...new Map(exams.map((exam) => [`${exam.language} ${exam.layout}`, exam])).values()].map(
    ({ language, layout }) => rankOf(exams, language, layout, today),
  );
