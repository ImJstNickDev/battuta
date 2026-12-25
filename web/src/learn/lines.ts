/** Turns words and sentences into lines that are pleasant to type. */
import { SHORT } from "./sentences";

export const LINE = { shortest: 26, longest: 44 };
/** Two lines of the shortest kind, and the space between them. */
export const SHORTEST_TEXT = 2 * LINE.shortest + 1;
export const LONGEST_TEXT = 1200;

/** Worse than anything that a line of the right length can cost. */
const OUTSIDE = 1000;

/** A sign that stands alone between two words, with its comma or without: `-`, `€,`, `+`. */
const SIGN = /^[^\p{L}\p{N}\s],?$/u;

/**
 * Breaks one paragraph as a book does: full lines, rather after a comma than before it, and a last
 * one as short as it comes.
 */
export function paragraph(text: string): string[] {
  const words = text.split(" ");
  // Two lines are read as two halves: "Ercole decide il decollo alle dieci, / ma il deltaplano..."
  const halves = text.length <= 2 * LINE.longest;
  const costs = [0];
  const starts = [0];
  for (let end = 1; end <= words.length; end++) {
    let best = Number.POSITIVE_INFINITY;
    let from = end - 1;
    let length = -1;
    const last = end === words.length;
    const before = words[end - 1] ?? "";
    // "St. / Moritz" is no pause.
    const pause = CLOSED.test(before) && !SHORT.test(before);
    const paused = last || pause ? 0 : halves ? 5 : 1.2;
    const cut = cutsBefore(words, end) ? 40 : 0;
    for (let start = end - 1; start >= 0; start--) {
      length += (words[start]?.length ?? 0) + 1;
      if (length > LINE.longest && start < end - 1) break;
      const empty = last
        ? Math.max(0, (halves ? 18 : 12) - length) / 3
        : ((LINE.longest - length) / 8) ** 2;
      // Every line costs something, or a short paragraph would become three.
      const cost = (costs[start] ?? 0) + 1.5 + paused + cut + empty;
      if (cost < best) {
        best = cost;
        from = start;
      }
    }
    costs.push(best);
    starts.push(from);
  }
  return linesAt(words, starts);
}

function linesAt(words: readonly string[], starts: readonly number[]): string[] {
  const lines: string[] = [];
  for (let end = words.length; end > 0; end = starts[end] ?? 0)
    lines.unshift(words.slice(starts[end], end).join(" "));
  return lines;
}

/**
 * A line that would begin here cuts something: a sign is kept with the word before it, or with
 * the one after it when it begins what somebody says.
 */
const cutsBefore = (words: readonly string[], at: number) => {
  const opens = (sign: number) => sign === 0 || /[.!?:]["')]*$/u.test(words[sign - 1] ?? "");
  if (SIGN.test(words[at] ?? "")) return !opens(at);
  return at > 0 && SIGN.test(words[at - 1] ?? "") && opens(at - 1);
};

/**
 * Breaks a text between words, into lines as even as they can be. `ends` holds the words after
 * which a line would better end: a sentence without its full stop, or a paragraph.
 *
 * `fits` is false when some line is too short or too long. Only a very long word, or a text of a
 * few words, can cause it.
 */
export function wrap(
  words: readonly string[],
  ends: ReadonlySet<number> = new Set(),
): { readonly lines: string[]; readonly fits: boolean } {
  // For each word: the cheapest way to end a line before it, and where that line starts.
  const costs = [0];
  const starts = [0];
  for (let end = 1; end <= words.length; end++) {
    let best = Number.POSITIVE_INFINITY;
    let from = end - 1;
    let length = -1;
    let crossed = 0;
    const cut = cutsBefore(words, end) ? 40 : 0;
    for (let start = end - 1; start >= 0; start--) {
      length += (words[start]?.length ?? 0) + 1;
      if (length > LINE.longest && start < end - 1) break;
      if (start < end - 1 && ends.has(start)) crossed++;
      const cost =
        (costs[start] ?? 0) +
        cut +
        crossed * 4 +
        ((LINE.longest - length) / 12) ** 2 +
        (length < LINE.shortest ? OUTSIDE + 20 * (LINE.shortest - length) : 0) +
        (length > LINE.longest ? OUTSIDE : 0);
      if (cost < best) {
        best = cost;
        from = start;
      }
    }
    costs.push(best);
    starts.push(from);
  }
  return { lines: linesAt(words, starts), fits: (costs.at(-1) ?? 0) < OUTSIDE };
}

/** One or more words that belong together: a word, a group of letters, a sentence. */
export type Item = string;

/** Where a sentence says by itself that it is over. */
export const CLOSED = /[.!?;:,]["')]*$/u;

/** A word without its marks and its capital, or the group as it is when it has no letters. */
const bare = (word = "") => word.toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, "") || word;

/** The end of a text and the beginning of the next are the same word. */
export const stammers = (before: string, after: string) =>
  bare(before.slice(before.lastIndexOf(" ") + 1)) === bare(after.split(" ", 1)[0]);

/** The shortest and the longest that a text for so many letters may be. */
export const roomFor = (letters: number) => {
  const least = Math.min(Math.max(Math.ceil(letters * 0.92), SHORTEST_TEXT), LONGEST_TEXT - 40);
  return { least, most: Math.min(Math.max(Math.ceil(letters * 1.08), least + 34), LONGEST_TEXT) };
};

/**
 * Takes items until the text is as long as asked, and puts them in lines. Never the same word
 * twice in a row, never a sentence or a line twice. Nothing when these items cannot do it.
 */
export function compose(
  items: Iterator<Item>,
  letters: number,
  { least, most }: { least: number; most: number } = roomFor(letters),
): string[] | undefined {
  const chosen: Item[] = [];
  let size = -1;
  // An item can be too long for what is left, or repeat the last word: the next may do.
  let skipped = 0;
  let broken = 0;
  for (let next = items.next(); !next.done && skipped < 300; next = items.next()) {
    const item = next.value;
    const again = item.includes(" ") && chosen.includes(item);
    if (again || size + 1 + item.length > most || stammers(chosen.at(-1) ?? "", item)) {
      skipped++;
      continue;
    }
    // No sentence fits any more: better a little less than one word that belongs to none of them.
    if (!item.includes(" ") && chosen.at(-1)?.includes(" ") && size >= least * 0.92) {
      const lines = linesOf(closed(chosen));
      if (lines) return lines;
    }
    skipped = 0;
    chosen.push(item);
    size += item.length + 1;
    if (size < least) continue;
    const lines = linesOf(closed(chosen));
    if (lines) return lines;
    if (broken++ > 40) return undefined;
    // The lines do not come out with this item: another one takes its place, or comes after it.
    if (broken % 3 === 0) continue;
    chosen.pop();
    size -= item.length + 1;
  }
  return undefined;
}

/** Phrases are kept apart by commas, and the last one has nothing after it. */
const closed = (items: readonly Item[]): Item[] => [
  ...items.slice(0, -1),
  ...items.slice(-1).map((item) => item.replace(/,$/u, "")),
];

export function linesOf(items: readonly Item[]): string[] | undefined {
  const words: string[] = [];
  const ends = new Set<number>();
  for (const item of items) {
    words.push(...item.split(" "));
    if (item.includes(" ") && !CLOSED.test(item)) ends.add(words.length - 1);
  }
  const { lines, fits } = wrap(words, ends);
  return fits && lines.length > 1 && new Set(lines).size === lines.length ? lines : undefined;
}
