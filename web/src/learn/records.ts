/** Files made of records: a line `# title`, then everything until the next one. */

export interface TextRecord {
  readonly title: string;
  readonly lines: readonly string[];
}

export function recordsOf(text: string): TextRecord[] {
  const records: { title: string; lines: string[] }[] = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("# ")) records.push({ title: line.slice(2).trim(), lines: [] });
    else if (line) {
      if (records.length === 0) records.push({ title: "", lines: [] });
      records.at(-1)?.lines.push(line);
    }
  }
  return records.filter(({ lines }) => lines.length > 0);
}

/**
 * What can be hidden by itself, written as in the file. A list of sentences can lose one of them; a
 * letter, a story and a rhyme are hidden whole.
 */
export const hideableIn = ({ lines }: TextRecord): readonly string[] =>
  lines.every((line) => line.length <= 80 && /[.!?]$/u.test(line)) ? lines : [lines.join("\n")];

/** The records of a book: every line is a paragraph. */
export const chaptersOf = (text: string) =>
  recordsOf(text).map(({ title, lines }) => ({ title, paragraphs: lines }));

/** How long some lines are, with the space that stands after each. */
export const lettersOf = (lines: readonly string[]): number =>
  lines.reduce((sum, line) => sum + line.length + 1, 0);
