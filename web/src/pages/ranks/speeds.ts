/** The speeds that the page of the ranks shows, and how it writes them. */
import params from "../../../../shared/params.json";
import { placeOf } from "../../game/ranks";
import type { RankState } from "../../game/types";
import { sortIn } from "../../learn/measure";
import type { Course } from "../../learn/types";
import { comparableOf, typicalOf } from "../../metrics/progress";
import { type Exam, figureOf, type Run, type Settings } from "../../model";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";

const { exam: rules } = params;

/** `speed` in letters a minute: "31 words a minute". */
export const inWords = (speed: number, unit: Settings["unit"]): string =>
  m.ranks_speed({ unit, speed: figureOf(speed, unit) });

/** The tests of this season that count for a rank, from the first. */
export const validOf = (
  exams: readonly Exam[],
  { season }: RankState,
  { language, layout }: Pick<Settings, "language" | "layout">,
): readonly Exam[] =>
  exams
    .filter(
      (exam) =>
        exam.language === language &&
        exam.layout === layout &&
        exam.accuracy >= rules.accuracy &&
        exam.day >= season.from &&
        exam.day <= season.to,
    )
    .toSorted((a, b) => a.at - b.at);

/** Those that still count for what comes next: the first three, then the ones of `next.tries`. */
export function lately(valid: readonly Exam[], { standing, next }: RankState): readonly Exam[] {
  if (!standing) return valid;
  const count = next?.tries.length ?? 0;
  if (count === 0) return [];
  return valid
    .slice(rules.placement)
    .filter(({ passage }) => passage || !next?.passage)
    .slice(-count);
}

/** The middle one of the last three: one test that went badly does not change the title. */
export function typical(valid: readonly Exam[]): number | undefined {
  const last = valid.slice(-3).map(({ speed }) => speed);
  return last.toSorted((a, b) => a - b)[Math.floor(last.length / 2)];
}

/** Before the first test: the speed of the progress page, and only from texts like those of a test.
    The first stops are two letters, and everybody is fast there. */
export const likely = (
  runs: readonly Run[],
  settings: Pick<Settings, "language" | "layout">,
  course: Course,
): number | undefined => typicalOf(comparableOf(runs, settings, sortIn(course)))?.speed;

/** The rank of the last season, and the best one of those before. There is room for two. */
export function pastOf({ past }: RankState): RankState["past"] {
  const [last, ...before] = past;
  const [best] = before.toSorted((a, b) => placeOf(b.standing) - placeOf(a.standing));
  return [last, best].filter((one) => one !== undefined);
}

/** How long an official test is, and what makes it count. */
export const rulesOf = (): string =>
  m.ranks_note({ minutes: rules.seconds / 60, accuracy: rules.accuracy });

/** Until when a test can be handed in: Unix time in milliseconds. */
export const hourOf = (until: number): string =>
  new Date(until).toLocaleTimeString(getLocale(), { timeStyle: "short" });
