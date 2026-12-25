/** Which of the most used words somebody can already type. Pure. */
import type { PathState } from "../../learn/types";

export interface Known {
  /** Out of all of them. */
  readonly words: number;
  readonly all: number;
  /** Out of each hundred words, the most used first. */
  readonly hundreds: readonly number[];
  /** The first words that ask for a key still to come. */
  readonly missing: readonly string[];
  /** What the next unit with new keys brings. */
  readonly next?: { readonly keys: readonly string[]; readonly words: number };
}

const NOTHING: ReadonlySet<string> = new Set();
const can = (word: string, keys: ReadonlySet<string>) =>
  Array.from(word).every((of) => keys.has(of));
export const countOf = (words: readonly string[], keys: ReadonlySet<string>) =>
  words.reduce((sum, word) => sum + (can(word, keys) ? 1 : 0), 0);

/** A key counts once its unit is behind, however well it goes: this is not about speed. */
export function knownOf(words: readonly string[], path: PathState): Known {
  const { units } = path.course;
  const last = units.findLast((unit) => path.stateOf(unit) === "done");
  const keys = last?.known ?? NOTHING;
  const mine = countOf(words, keys);
  const next = units.find(
    (unit) =>
      unit.keys.length > 0 && path.stateOf(unit) !== "done" && countOf(words, unit.known) > mine,
  );
  return {
    words: mine,
    all: words.length,
    hundreds: Array.from({ length: Math.ceil(words.length / 100) }, (_, index) =>
      countOf(words.slice(index * 100, (index + 1) * 100), keys),
    ),
    missing: words.filter((word) => !can(word, keys)).slice(0, 5),
    ...(next && { next: { keys: next.keys, words: countOf(words, next.known) } }),
  };
}
