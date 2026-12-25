/** What somebody has typed already: a text prefers the sentences that they have not met yet. */
import type { Run } from "../model";

/** Runs to look at. The sentences of a language are over sooner, and then the oldest come back. */
const LATEST = 500;
/** Words that stand one after the other in a text, and how many of its first ones are looked at. */
const ROW = 3;
const FIRST = 8;

const wordsOf = (text: string): readonly string[] =>
  text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [text];

export class Seen {
  readonly #places = new Map<string, number>();
  #last = 0;

  constructor(runs: readonly Run[] = []) {
    for (const run of runs.slice(-LATEST)) this.add(run);
  }

  add({ lines, glue }: Pick<Run, "lines" | "glue">): void {
    this.#last++;
    // The words of the rain do not make sentences.
    if (glue === "") return;
    const words = wordsOf(lines.join(" "));
    for (let at = 0; at < words.length; at++)
      this.#places.set(words.slice(at, at + ROW).join(" "), this.#last);
    // A command can have one word alone: `df -h /`.
    for (const line of lines) {
      const few = wordsOf(line);
      if (few.length < ROW) this.#places.set(few.join(" "), this.#last);
    }
  }

  /** How recently a text was typed, by its beginning: 0 for never. */
  when(text: string): number {
    const words = wordsOf(text).slice(0, FIRST);
    // Many letters begin with "ecco le cose": every row of three has to have been met.
    let oldest = this.#last;
    for (let at = 0; at === 0 || at <= words.length - ROW; at++)
      oldest = Math.min(oldest, this.#places.get(words.slice(at, at + ROW).join(" ")) ?? 0);
    return oldest;
  }

  /** The first ones have never been met, the last ones have just been typed. */
  freshest<Item>(items: readonly Item[], textOf: (item: Item) => string): Item[] {
    if (this.#last === 0) return [...items];
    const places = new Map(items.map((item) => [item, this.when(textOf(item))]));
    return items.toSorted((a, b) => (places.get(a) ?? 0) - (places.get(b) ?? 0));
  }
}
