/** The words of the end of a text: a title, one sentence, and what each star was for. */
import params from "../../../../shared/params.json";
import { named } from "../../app/names";
import { inFigures } from "../../app/numbers";
import { repairedBy } from "../../game/streak";
import { levelIn, passed as wonGame, PASSED } from "../../learn/free";
import { isQuick, marksOf, wordsNeeded } from "../../learn/path";
import { accuracyOf, figureOf, type Run, type Settings, speedOf } from "../../model";
import { m } from "../../paraglide/messages";
import type { Outcome } from "../../state/app.svelte";
import { shareOf } from "../path/book";
import type { Advice } from "./advice";
import { isFree, type Next } from "./next";
import { nameOf } from "./say";
import type { Game, Task } from "./task";

export interface Mark {
  readonly name: string;
  readonly detail: string;
  readonly won: boolean;
}

function fastOf(run: Run, usual: number, unit: Settings["unit"], game: Game, first: boolean) {
  const { score } = run;
  const { words } = score;
  // Enough for the star, and there is none: it has to say why.
  const quick = isQuick(run, usual);
  const wrong =
    quick && accuracyOf(score) < params.review.under
      ? m.lesson_mark_fast_wrong({ needed: params.review.under })
      : undefined;
  if (words && game !== "text") {
    const told = m.lesson_mark_words_more({ kind: game, won: words.taken, all: words.all });
    return {
      name: { rain: m.lesson_mark_rain, echo: m.lesson_mark_echo, beat: m.lesson_mark_beat }[
        game
      ](),
      detail:
        wrong ?? (quick ? told : m.lesson_mark_words_missing({ told, needed: wordsNeeded(run) })),
    };
  }
  const speed = figureOf(speedOf(score), unit);
  return {
    name: m.lesson_mark_fast(),
    detail:
      wrong ??
      (first
        ? m.lesson_mark_fast_first({ unit, speed })
        : m.lesson_mark_fast_more({ unit, speed, usual: inFigures(figureOf(usual, unit)) })),
  };
}

export function marksFor(
  { game }: Pick<Task, "game">,
  {
    run,
    usual,
    measured,
    passed,
    marks: given,
  }: Pick<Outcome, "run" | "usual" | "measured" | "passed" | "marks">,
  unit: Settings["unit"],
): readonly Mark[] {
  const { score } = run;
  const marks = given ?? marksOf(run, usual);
  const [right, typed] = [inFigures(score.right), inFigures(score.typed)];
  return [
    { name: m.lesson_mark_end(), detail: "", won: marks.end },
    {
      name: m.lesson_mark_precise(),
      // After a challenge that was lost, one limit is enough: the one to pass.
      detail:
        marks.precise || passed === false
          ? m.lesson_mark_precise_more({ right, typed })
          : m.lesson_mark_precise_missing({
              right,
              typed,
              needed: inFigures(Math.ceil((params.stars.accuracy * score.typed) / 100)),
            }),
      won: marks.precise,
    },
    { ...fastOf(run, usual, unit, game, !measured), won: marks.fast },
  ];
}

/** Letters out of 100 that may be missing for somebody to be almost there. */
const NEARLY = 10;

export function titleOf(
  task: Task,
  { passed, run }: Outcome,
  five: boolean,
  party = false,
): string {
  if (task.first) return m.lesson_end_first();
  if (passed === false)
    return accuracyOf(run.score) + NEARLY >= (task.needed ?? 0)
      ? m.lesson_end_missed()
      : m.lesson_end_missed_far();
  if (repairedBy(run)) return m.lesson_end_repair();
  if (passed) return m.lesson_end_challenge();
  const { now, after } = task.page ?? {};
  if (after && after.share >= 1) return m.lesson_end_book();
  if (now && after && after.chapter > now.chapter) return m.lesson_end_chapter();
  if (party) return m.lesson_end_party();
  if (five) return m.lesson_end_five();
  if (task.page) return m.lesson_end_page();
  // What somebody has chosen is no stop of the path.
  return isFree(task.place) ? m.lesson_end_free() : m.lesson_end();
}

const LEVELS = { rain: m.free_level_rain, echo: m.free_level_echo, beat: m.free_level_beat };

/** Of the most used words, how many somebody can type with the keys of this unit, and without. */
export interface Reach {
  readonly before: number;
  readonly now: number;
  readonly all: number;
}

/** One sentence: the one that matters most. */
export function leadOf(
  {
    first,
    place,
    needed = 0,
    unit,
    stop,
    game,
    page,
  }: Pick<Task, "first" | "place" | "needed" | "unit" | "stop" | "game" | "page">,
  {
    run,
    passed,
    opened,
    over,
    streak,
  }: Pick<Outcome, "run" | "passed" | "opened" | "over" | "streak">,
  advice: Advice | undefined,
  { left, again, needed: now = needed }: Pick<Next, "left" | "again" | "needed">,
  reach?: Reach,
): string {
  const accuracy = accuracyOf(run.score);
  if (first) return m.lesson_lead_first();
  if (passed === false) {
    if (!again) return m.lesson_lead_missed_review({ accuracy, needed });
    return now < needed
      ? m.lesson_lead_missed_easier({ accuracy, needed, now })
      : m.lesson_lead_missed({ accuracy, needed });
  }
  if (over) return m.lesson_lead_over();
  if (reach)
    return m.lesson_lead_reach({
      now: inFigures(reach.now),
      all: inFigures(reach.all),
      before: inFigures(reach.before),
    });
  if (opened) return m.lesson_lead_opened({ name: named(opened.names) });
  if (page && page.after.share >= 1) return isFree(place) ? "" : m.lesson_lead_book_over();
  if (repairedBy(run)) return m.lesson_lead_repair({ days: streak.days });
  if (place.startsWith("stop:") && !needed && left > 0 && accuracy < params.review.under)
    return m.lesson_lead_review();
  if (place.startsWith("game:") && game !== "text") {
    const level = levelIn(run);
    if (wonGame(run)) return m.free_level_won({ level });
    return LEVELS[game]({ level: level + 1, needed: PASSED });
  }
  // In a game the words come and go by themselves: its numbers say little of the hands.
  if (game === "text" && advice?.kind === "letter")
    return m.lesson_advice_letter({
      letter: nameOf(advice.letter),
      times: advice.times,
      all: advice.all,
    });
  if (game === "text" && advice?.kind === "hurry")
    return m.lesson_advice_hurry({ count: advice.count });
  if (game === "text" && advice?.kind === "pauses") return m.lesson_advice_pauses();
  if (page) return shareOf(page.after);
  return left > 0 && unit && stop ? m.lesson_lead_left({ left, name: named(unit.names) }) : "";
}
