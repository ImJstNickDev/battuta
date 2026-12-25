/** The texts that belong to no stop: of the speed tests, and of the challenge of the week. */
import { loadCommon, loadSentences } from "./content";
import { compose, linesOf, SHORTEST_TEXT, stammers } from "./lines";
import { ranked, sentencesFor, vocabulary } from "./pools";
import { chain, type Dice, diceOf, forever, hash, once } from "./random";
import { codeOf } from "./sentences";
import { madeOf, spelt, typable } from "./typable";
import type { Layout, Text } from "./types";

/** Three minutes for whoever types two hundred letters in one. */
const WEEK_LETTERS = 600;

/** Capitals inside a sentence, digits, marks and accents make it hard. */
const strange = (text: string) =>
  (text.slice(1).match(/[^\p{ASCII}]|[\p{Lu}\d,;:'"?!-]/gu)?.length ?? 0) / text.length;

/**
 * The hard challenge of a week such as `2026-W52`: the same for everybody who types a language.
 * A sentence that is hidden, or that the keyboard cannot type, is passed over, and the others stay
 * in their place.
 */
export async function textForWeek(
  language: string,
  week: string,
  hidden: ReadonlySet<string> = new Set(),
  layout?: Layout,
): Promise<Text> {
  const everything = (await loadSentences(language)).map(({ text }) => text);
  const difficult = ranked(everything, strange).slice(0, Math.ceil(everything.length / 2));
  const chosen = ranked(difficult, (text) => hash(`${week} ${text}`));
  const keyboard = layout && typable(layout);
  const shown = chosen.flatMap((text) => {
    const written = keyboard ? spelt(text, language, keyboard) : text;
    return hidden.has(codeOf(text)) || (keyboard && !madeOf(written, keyboard)) ? [] : [written];
  });
  const room = { least: WEEK_LETTERS - 60, most: WEEK_LETTERS };
  const lines =
    compose(shown.values(), WEEK_LETTERS, room) ??
    // A language can have no sentences yet.
    compose(forever(diceOf(week), await loadCommon(language)), WEEK_LETTERS, room);
  return { lines: lines ?? [], glue: " ", fresh: "" };
}

export interface TestRequest {
  readonly language: string;
  readonly layout: Layout;
  /** How long the test lasts. Either is enough. */
  readonly length: { readonly seconds: number } | { readonly words: number };
  readonly of: "words" | "sentences";
  readonly seed: number;
  readonly hidden: ReadonlySet<string>;
}

/** Nobody types more than this in a minute, so that no test ends before its time. */
const FASTEST = 1100;

/** Two lines cannot be made with less. */
const FEWEST_WORDS = 10;

/** The text of a speed test: common words, or sentences. */
export async function textForTest(request: TestRequest): Promise<Text> {
  const { language, layout, length, of, seed, hidden } = request;
  const allowed = typable(layout);
  const reader = { language, allowed, keyboard: allowed, hidden };
  const items =
    of === "words" ? (await vocabulary(reader)).slice(0, 1000) : await sentencesFor(reader);
  for (let attempt = 0; attempt < 20; attempt++) {
    const dice = diceOf(`test ${of} ${seed} ${attempt}`);
    const lines =
      "seconds" in length
        ? timed(dice, items, of, (FASTEST * length.seconds) / 60)
        : linesOf(counted(dice, items, Math.max(length.words, FEWEST_WORDS)));
    if (lines) return { lines, glue: " ", fresh: "" };
  }
  // Too few sentences, or too many hidden ones.
  return of === "words"
    ? { lines: [], glue: " ", fresh: "" }
    : textForTest({ ...request, of: "words" });
}

function timed(dice: Dice, items: readonly string[], of: string, letters: number) {
  const all =
    of === "words" ? forever(dice, items) : chain(once(dice, items), forever(dice, items));
  return compose(all, letters, { least: Math.max(letters, SHORTEST_TEXT), most: letters + 200 });
}

/** Items with so many words in all. */
function counted(dice: Dice, items: readonly string[], count: number): string[] {
  const chosen: string[] = [];
  let left = count;
  let turns = 0;
  for (const item of forever(dice, items)) {
    if (left <= 0 || turns++ > 20_000) break;
    const size = item.split(" ").length;
    const rest = left - size;
    // The last sentences have to bring the count to its end: three words are the shortest one.
    if (rest < 0 || (size > 1 && rest > 0 && rest < 6)) continue;
    if (stammers(chosen.at(-1) ?? "", item)) continue;
    chosen.push(item);
    left = rest;
  }
  return chosen;
}
