/** What there is to type at a place, with everything that its page has to say. */
import params from "../../../../shared/params.json";
import { named } from "../../app/names";
import { characters } from "../../engine/typing";
import { hardOfSection, hardOfWeek } from "../../game/hard";
import { kindAt } from "../../learn/free";
import { whoIsOnRidges } from "../../learn/layouts";
import { isLook } from "../../learn/look";
import { usualOf } from "../../learn/path";
import type { Layout, Names, Stop, StopKind, Unit } from "../../learn/types";
import { padFinger } from "../../look/keypad";
import { groundOf } from "../../look/stairs";
import { partsOf } from "../../model";
import { m } from "../../paraglide/messages";
import { keyName, list } from "../me/say";
import { getLocale } from "../../paraglide/runtime";
import { app } from "../../state/app.svelte";
import { type Exercise, exerciseAt, type PageInfo } from "../../state/exercise";
import { codeName } from "../free/code";
import type { TypingProps } from "./Typing.svelte";
import { wayOf } from "./way";

/** How it is typed. Most of the stops are only a text. */
export type Game = "text" | "rain" | "echo" | "beat";

export interface Task extends Omit<TypingProps, "onfinish" | "onleave"> {
  readonly place: string;
  readonly game: Game;
  readonly layout: Layout;
  /** Only for what belongs to the path. */
  readonly unit?: Unit;
  readonly stop?: Stop;
  /** Letters right out of 100, for what can be missed. */
  readonly needed?: number;
  /** The first text of all. */
  readonly first: boolean;
  readonly page?: PageInfo;
}

/** What each kind of stop is called, and what there is to do, in one sentence. */
const KINDS: Readonly<
  Record<StopKind, readonly [name: () => string, intro: (inputs: { needed: number }) => string]>
> = {
  keys: [m.path_keys, m.lesson_intro_keys],
  mix: [m.path_mix, m.lesson_intro_mix],
  combos: [m.path_combos, m.lesson_intro_combos],
  words: [m.path_words, m.lesson_intro_words],
  sentences: [m.path_sentences, m.lesson_intro_sentences],
  text: [m.path_text, m.lesson_intro_text],
  review: [m.path_review, m.lesson_intro_review],
  sprint: [m.path_sprint, m.lesson_intro_sprint],
  rain: [m.path_rain, m.lesson_intro_rain],
  echo: [m.path_echo, m.lesson_intro_echo],
  beat: [m.path_beat, m.lesson_intro_beat],
  challenge: [m.path_challenge, m.lesson_intro_challenge],
  hard: [m.path_hard, m.lesson_intro_hard],
};

/** The challenge of a week is no stop of a path, and asks for as much as the others like it. */
const HARD = params.hard.accuracy;

/** Slow pairs that are named, out of the ones in a text: the slowest. */
const SOME = 4;

/** Nothing when there is no such place, or when it is still closed. */
export async function taskAt(asked: string): Promise<Task | undefined> {
  const exercise = await exerciseAt(asked);
  if (!exercise) return undefined;
  const { place, language, text, unit, stop, fresh, page } = exercise;
  const [kind = ""] = partsOf(place);
  const course = await app.courseIn(language);
  const way = unit && wayOf(course, unit);
  const state = unit && way?.stopsOf(unit).find((one) => one.place === place)?.state;
  const onPath = kind === "stop" || kind === "review" || (kind === "hard" && unit !== undefined);
  if (onPath && (!state || state === "later")) return undefined;

  const layout = await app.keyboard();
  const { lines, glue, notes = [] } = text;
  // Measured with other letters, the text would jump when its own arrive.
  if (glue === "\n") await (await import("../../look/typefaces")).bring("typeface.code");
  const first =
    place === `stop:${course.units[0]?.stops[0]?.id ?? ""}` &&
    app.runs.every((run) => isLook(run.place));
  const needed = stop?.needed ?? (kind === "hard" ? HARD : undefined);
  const game =
    stop?.kind === "rain" || stop?.kind === "echo" || stop?.kind === "beat" ? stop.kind : "text";
  // In the rain there is always one more word: only the time ends it.
  const seconds = game === "rain" ? 60 * exercise.minutes : exercise.seconds;
  return {
    place,
    language,
    layout,
    lines,
    glue,
    game,
    first,
    ...(page && { page }),
    keeps: page !== undefined,
    ...(await wordsOf(exercise, layout, first)),
    // Nobody can fail the first text of all, nor a game by going on.
    manner: first || game !== "text" ? "stop" : exercise.manner,
    fresh: [...fresh].join(""),
    // The hands show all the keys of somebody, and not only those of a text.
    known: new Set([...((unit ?? app.path?.unit)?.known ?? []), ...characters(lines.join(glue))]),
    usual: way?.usual ?? usualOf(app.runs, language, place),
    notes: notes.map((note: Names) => (Object.keys(note).length > 0 ? named(note) : "")),
    ground: kindAt(place)
      ? "mint"
      : groundOf(page?.now.chapter ?? ((unit ?? app.path?.unit)?.number ?? 1) - 1),
    ...(seconds !== undefined && { seconds }),
    ...(needed !== undefined && { needed }),
    ...(unit && (onPath || kind === "skip") && { unit }),
    ...(stop && { stop }),
  };
}

/** A pause is promised only when there is one to win. */
function hardWords(place: string, stop: Stop | undefined): string {
  const { won } = stop
    ? hardOfSection(app.runs, stop.id)
    : hardOfWeek(app.runs, partsOf(place)[1] ?? "", app.today);
  if (won) return m.lesson_intro_hard_won();
  const most = params.streak.pauses;
  if (app.streak.pauses >= most) return m.lesson_intro_hard_full({ most });
  return m.lesson_intro_hard({ needed: HARD });
}

/** Its name, and what there is to do. */
async function wordsOf(
  { place, text, stop, page, seconds, pairs }: Exercise,
  layout: Layout,
  first: boolean,
): Promise<{ readonly name: string; readonly intro: string }> {
  const [kind = "", folder = ""] = partsOf(place);
  if (page) {
    const { pagesFrom } = await import("../path/book");
    const odd = new Intl.ListFormat(getLocale()).format(characters(page.odd));
    return {
      name: page.book.title,
      intro: odd
        ? m.lesson_intro_book_odd({ odd })
        : m.lesson_intro_book({ where: pagesFrom(page.book, page.now, page.letters) }),
    };
  }
  if (kind === "hard")
    return { name: stop ? m.path_hard() : m.path_challenge(), intro: hardWords(place, stop) };
  if (kind === "repair") return { name: m.path_review(), intro: m.lesson_intro_repair() };
  if (kind === "pairs") return { name: m.lesson_name_pairs(), intro: m.lesson_intro_pairs() };
  if (kind === "words") return { name: m.me_words(), intro: m.lesson_intro_slow_words() };
  if (kind === "test")
    return {
      name: m.lesson_name_test(),
      intro: seconds ? m.lesson_intro_test() : m.lesson_intro_words(),
    };
  const [name, intro] = KINDS[stop?.kind ?? "hard"];
  if (
    stop?.kind === "keys" &&
    app.settings.digits === "keypad" &&
    /^[\d\s]+$/u.test(text.lines.join(" "))
  )
    return {
      name: name(),
      // The middle finger of either hand.
      intro: m.lesson_intro_pad({ finger: padFinger(layout, "5") % 5 === 2 ? "middle" : "other" }),
    };
  if (first) return { name: name(), intro: m.lesson_first({ who: whoIsOnRidges(layout) }) };
  if (text.glue === "\n")
    return {
      name: kind === "code" ? codeName(folder) : name(),
      intro: stop?.needed
        ? m.lesson_intro_challenge({ needed: stop.needed })
        : m.lesson_intro_code(),
    };
  if (text.back) {
    const keys = list(text.back.map(keyName));
    return { name: name(), intro: m.lesson_intro_back({ count: text.back.length, keys }) };
  }
  if (kind === "review") return { name: name(), intro: m.lesson_intro_review_added() };
  // The games and the challenge have rules to tell.
  if (pairs && (stop?.kind === "words" || stop?.kind === "sentences")) {
    return { name: name(), intro: m.lesson_intro_own({ pairs: list(pairs.slice(0, SOME)) }) };
  }
  return { name: name(), intro: intro({ needed: stop?.needed ?? HARD }) };
}
