/** The words of the end of a text: a title, one sentence, and what each star was for. */
import params from "../../../../shared/params.json";
import { inFigures } from "../../app/numbers";
import { levelIn, passed as wonGame, PASSED } from "../../learn/free";
import { marksOf } from "../../learn/path";
import { accuracyOf, type Score, type Settings, speedOf } from "../../model";
import { m } from "../../paraglide/messages";
import type { Outcome } from "../../state/app.svelte";
import { named } from "../path/items";
import type { Advice } from "./advice";
import { isFree, type Next } from "./next";
import { nameOf } from "./say";
import type { Game, Task } from "./task";

export interface Mark {
  readonly name: string;
  readonly detail: string;
  readonly won: boolean;
}

const inUnit = (letters: number, unit: Settings["unit"]) =>
  inFigures(Math.round(unit === "words" ? letters / 5 : letters));

function fastOf(score: Score, usual: number, unit: Settings["unit"], game: Game, first: boolean) {
  const { words } = score;
  // Enough for the star, and there is none: it has to say why.
  const quick = words
    ? 100 * words.taken >= params.stars.rain * words.all
    : speedOf(score) >= usual;
  const wrong =
    quick && accuracyOf(score) < params.review.under
      ? m.lesson_mark_fast_wrong({ needed: params.review.under })
      : undefined;
  if (words && game !== "text")
    return {
      name: { rain: m.lesson_mark_rain, echo: m.lesson_mark_echo, beat: m.lesson_mark_beat }[
        game
      ](),
      detail: wrong ?? m.lesson_mark_words_more({ kind: game, won: words.taken, all: words.all }),
    };
  const speed = inUnit(speedOf(score), unit);
  return {
    name: m.lesson_mark_fast(),
    detail:
      wrong ??
      (first
        ? m.lesson_mark_fast_first({ unit, speed })
        : m.lesson_mark_fast_more({ unit, speed, usual: inUnit(usual, unit) })),
  };
}

export function marksFor(
  { game }: Pick<Task, "game">,
  { run, usual, marks: given }: Outcome,
  first: boolean,
  unit: Settings["unit"],
): readonly Mark[] {
  const { score } = run;
  const marks = given ?? marksOf(run, usual);
  const [right, typed] = [inFigures(score.right), inFigures(score.typed)];
  return [
    { name: m.lesson_mark_end(), detail: m.lesson_mark_end_more(), won: marks.end },
    {
      name: m.lesson_mark_precise(),
      detail: marks.precise
        ? m.lesson_mark_precise_more({ right, typed })
        : m.lesson_mark_precise_missing({
            right,
            typed,
            needed: inFigures(Math.ceil((params.stars.accuracy * score.typed) / 100)),
          }),
      won: marks.precise,
    },
    { ...fastOf(score, usual, unit, game, first), won: marks.fast },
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
  if (task.place.startsWith("repair:")) return m.lesson_end_repair();
  if (passed) return m.lesson_end_challenge();
  if (party) return m.lesson_end_party();
  if (five) return m.lesson_end_five();
  // What somebody has chosen, or a page of a book, is no stop of the path.
  return isFree(task.place) || task.place.startsWith("book:")
    ? m.lesson_end_free()
    : m.lesson_end();
}

const LEVELS = { rain: m.free_level_rain, echo: m.free_level_echo, beat: m.free_level_beat };

/** One sentence: the one that matters most. */
export function leadOf(
  { first, place, needed = 0, unit, stop, game }: Task,
  { run, passed, opened, streak }: Outcome,
  advice: Advice | undefined,
  { left, again, needed: now = needed }: Next,
): string {
  const accuracy = accuracyOf(run.score);
  if (first) return m.lesson_lead_first({ count: run.score.typed });
  if (passed === false) {
    if (!again) return m.lesson_lead_missed_review({ accuracy, needed });
    return now < needed
      ? m.lesson_lead_missed_easier({ accuracy, needed, now })
      : m.lesson_lead_missed({ accuracy, needed });
  }
  if (opened) return m.lesson_lead_opened({ name: named(opened.names) });
  if (place.startsWith("repair:")) return m.lesson_lead_repair({ days: streak.days });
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
      letter: capital(nameOf(advice.letter)),
      times: advice.times,
      all: advice.all,
    });
  if (game === "text" && advice?.kind === "hurry")
    return m.lesson_advice_hurry({ count: advice.count });
  if (game === "text" && advice?.kind === "pauses") return m.lesson_advice_pauses();
  return left > 0 && unit && stop ? m.lesson_lead_left({ left, name: named(unit.names) }) : "";
}

/** At the head of a sentence. The letter itself stays small. */
const capital = (text: string) =>
  text.length > 1 ? text.replace(/^\p{L}/u, (letter) => letter.toUpperCase()) : text;
