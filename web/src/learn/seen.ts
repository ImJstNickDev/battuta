/** What somebody has typed already: a text prefers the sentences that they have not met yet. */
import type { Run } from "../model";

/** Runs to look at. The sentences of a language are over sooner, and then the oldest come back. */
const LATEST = 500;
/** Words that are enough to know a sentence, or a line of code, from its beginning. */
const FIRST = 3;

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
      this.#places.set(words.slice(at, at + FIRST).join(" "), this.#last);
  }

  /** The first ones have never been met, the last ones have just been typed. */
  freshest<Item>(items: readonly Item[], textOf: (item: Item) => string): Item[] {
    if (this.#last === 0) return [...items];
    const places = new Map(
      items.map((item) => {
        const key = wordsOf(textOf(item)).slice(0, FIRST).join(" ");
        return [item, this.#places.get(key) ?? 0];
      }),
    );
    return items.toSorted((a, b) => (places.get(a) ?? 0) - (places.get(b) ?? 0));
  }
}
