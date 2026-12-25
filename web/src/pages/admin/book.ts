/** The sentences and the texts of a language, as an administrator reads them. */
import type { Sentence } from "../../learn/content";
import { codeOf } from "../../learn/sentences";

export interface Line extends Sentence {
  readonly code: string;
  /** What a search compares. */
  readonly folded: string;
}

/** Whoever searches writes `perche` for `perché`, and an apostrophe of any shape. */
export const fold = (text: string): string =>
  text.normalize("NFD").replaceAll(/\p{M}/gu, "").replaceAll("’", "'").toLowerCase();

/**
 * The same sentence can stand in two files, and hiding one hides both: it is read once. The kinds
 * follow each other as in `order`, and the ones that are not in it come last.
 */
export function linesOf(sentences: readonly Sentence[], order: readonly string[]): Line[] {
  const lines = new Map<string, Line>();
  for (const { text, kind } of sentences) {
    const code = codeOf(text);
    if (!lines.has(code)) lines.set(code, { text, kind, code, folded: fold(text) });
  }
  const rank = ({ kind }: Line) => (order.includes(kind) ? order.indexOf(kind) : order.length);
  return [...lines.values()].toSorted((one, other) => rank(one) - rank(other));
}

/** Those with every word of the search, in any order. */
export function find(lines: readonly Line[], search: string): readonly Line[] {
  const words = fold(search).split(/\s+/u).filter(Boolean);
  if (words.length === 0) return lines;
  return lines.filter(({ folded }) => words.every((word) => folded.includes(word)));
}

export interface Chapter {
  readonly kind: string;
  readonly lines: Line[];
}

/** The first `most` lines, cut where the kind changes. */
export function chaptersOf(lines: readonly Line[], most: number): Chapter[] {
  const chapters: Chapter[] = [];
  for (const line of lines.slice(0, most)) {
    const last = chapters.at(-1);
    if (last?.kind === line.kind) last.lines.push(line);
    else chapters.push({ kind: line.kind, lines: [line] });
  }
  return chapters;
}
