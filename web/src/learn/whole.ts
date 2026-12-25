/** Texts that come from a file as they are: letters, stories, code. */
import { averageOf, FEWEST, type Kitchen, startingIn } from "./choose";
import { LONGEST_TEXT, paragraph, SHORTEST_TEXT } from "./lines";
import { recordsAt, type Shelf, shownOf } from "./pools";
import { diceOf, shuffled } from "./random";
import { lettersOf, type TextRecord } from "./records";
import { sentencesIn } from "./sentences";
import { madeOf, spelt } from "./typable";
import type { StopKind, Text, Unit } from "./types";

/** Stops that want whole lines of a file, and not only its words. */
export const WHOLE: ReadonlySet<StopKind> = new Set([
  "sentences",
  "text",
  "challenge",
  "hard",
  "mix",
]);

export const isFile = ({ source }: Unit) => source?.startsWith("file:") ?? false;

export async function fromFile(
  kitchen: Kitchen,
): Promise<Pick<Text, "lines" | "glue" | "notes"> | undefined> {
  const { language, unit, stop, allowed, keyboard, hidden } = kitchen;
  if (!unit.source || !isFile(unit) || !WHOLE.has(stop.kind)) return undefined;
  const shelf = await recordsAt(unit.source.slice(5));
  const written = shelf.code
    ? shelf.records
    : shelf.records.flatMap((record) => {
        const { title, lines } = shownOf(record, hidden);
        if (lines.length === 0) return [];
        return [{ title, lines: lines.map((line) => spelt(line, language, keyboard)) }];
      });
  // Real code has a sign every six letters or so: too few to learn them.
  if (shelf.code && stop.kind === "mix" && unit.keys.length > 0) return undefined;
  // What the source names has to be typed even where the unit forgot to teach a sign of it.
  const known = written.filter(({ lines }) => madeOf(lines.join(""), allowed));
  const all =
    known.length > 0 ? known : written.filter(({ lines }) => madeOf(lines.join(""), keyboard));
  if (all.length === 0) return undefined;
  // The last third is for the challenge. Units that share some records, such as the signs of a
  // language and its first pieces, find them in the same order.
  const records = shuffled(diceOf(unit.source), all);
  const kept = records.length < 3 ? 0 : Math.ceil(records.length / 3);
  const mine =
    stop.kind === "challenge" ? records.slice(-kept) : records.slice(0, records.length - kept);
  if (shelf.code) return codeFrom(mine, kitchen, shelf);
  const lines = storyFrom(mine, kitchen);
  // A foreign keyboard can leave a single short record: its words make a text all the same.
  return lines.length > 1 ? { lines, glue: " " } : undefined;
}

/**
 * Whole records, from the one that this seed starts with, as many as there is time for. An empty
 * line stands between two pieces of a program, as in any file, and none between two commands.
 */
function codeFrom(
  records: readonly TextRecord[],
  kitchen: Kitchen,
  { notes }: Shelf,
): Pick<Text, "lines" | "glue" | "notes"> {
  const { letters, seen } = kitchen;
  const size = averageOf(records.map(({ lines }) => lines.join("\n")));
  const apart = Math.max(1, Math.round(letters / size));
  const deck = seen.freshest(startingIn(kitchen, records, apart, WHOLE), ({ lines }) =>
    lines.join("\n"),
  );
  const lines: string[] = [];
  for (const { lines: next } of deck) {
    // Nothing stands after the last line.
    const now = lettersOf(lines) - 1;
    if (lines.length > 1 && now >= Math.max(letters * 0.9, FEWEST)) break;
    // One more record only if it brings the text nearer to its length.
    if (lines.length > 1 && now >= FEWEST && now + lettersOf(next) > letters * 1.25) continue;
    if (lines.length > 0 && notes.size === 0) lines.push("");
    lines.push(...next);
  }
  // A record too long for the time is typed up to a line, never less than two.
  const most = Math.min(letters * 1.4, LONGEST_TEXT);
  const upTo = (end: number) => lettersOf(lines.slice(0, end)) - 1;
  let end = lines.length;
  while (end > 2 && upTo(end) > most && upTo(end - 1) >= FEWEST) end--;
  if (!lines[end - 1]) end--;
  const typed = lines.slice(0, end);
  return {
    lines: typed,
    glue: "\n",
    ...(notes.size > 0 && { notes: typed.map((line) => notes.get(line) ?? {}) }),
  };
}

/** A paragraph, or one sentence of a paragraph too long for the time there is. */
interface Piece {
  readonly text: string;
  /** Which paragraph of its record it comes from. */
  readonly paragraph: number;
}

const sizeOf = (pieces: readonly Piece[]) => lettersOf(pieces.map(({ text }) => text)) - 1;
const joinedFrom = (pieces: readonly Piece[], first: number) =>
  pieces
    .slice(first)
    .map(({ text }) => text)
    .join(" ");

/**
 * Letters, stories, tongue twisters: each from its beginning to its end. One that is too long for
 * the time goes on in the next text, from the paragraph where it was left.
 */
function storyFrom(records: readonly TextRecord[], kitchen: Kitchen): string[] {
  const { letters, seen } = kitchen;
  const stories = records.map(({ lines }) =>
    lines.flatMap((text, at): Piece[] =>
      text.length > letters * 0.6
        ? sentencesIn(text).map((sentence) => ({ text: sentence, paragraph: at }))
        : [{ text, paragraph: at }],
    ),
  );
  // Where somebody stopped, the next piece was typed longer ago than the one before it.
  const begun: Piece[][] = [];
  for (const story of stories) {
    // "Grazie, Paola" is too little to know it by.
    const times = story.map(({ text }, at) =>
      seen.when(text.split(" ").length > 3 ? text : joinedFrom(story, at)),
    );
    const next = times.findIndex((time, at) => at > 0 && time < (times[at - 1] ?? 0));
    const left = story.slice(next);
    if (next > 0 && sizeOf(left) >= SHORTEST_TEXT) {
      begun.push(left);
      break;
    }
  }
  const apart = Math.max(
    1,
    Math.round(letters / averageOf(stories.map((one) => joinedFrom(one, 0)))),
  );
  const deck = seen.freshest(startingIn(kitchen, stories, apart, WHOLE), (story) =>
    joinedFrom(story, 0),
  );
  const chosen: Piece[][] = [];
  let size = 0;
  for (const story of [...begun, ...deck]) {
    const whole = size + sizeOf(story) <= Math.min(letters * 1.3, LONGEST_TEXT);
    // Better a shorter text than one more letter without its end.
    if (!whole && size >= Math.max(letters * 0.4, SHORTEST_TEXT)) continue;
    const taken = whole ? story : takenFrom(story, letters - size);
    chosen.push(taken);
    size += sizeOf(taken) + 1;
    if (!whole || size >= letters * 0.85) break;
  }
  return linesFrom(chosen);
}

/** The first pieces of a story, and also the last ones when only a greeting would remain. */
function takenFrom(story: Piece[], letters: number): Piece[] {
  let end = 1;
  const upTo = (last: number) => sizeOf(story.slice(0, last));
  while (end < story.length) {
    const next = upTo(end + 1);
    if (upTo(end) >= SHORTEST_TEXT && next - letters > letters - upTo(end)) break;
    if (next > LONGEST_TEXT) break;
    end++;
  }
  const left = sizeOf(story.slice(end));
  return left <= Math.max(FEWEST, letters * 0.3) && upTo(story.length) <= LONGEST_TEXT
    ? story
    : story.slice(0, end);
}

/** A paragraph begins on a new line, as in any letter: that is how a greeting is seen. */
function linesFrom(stories: readonly (readonly Piece[])[]): string[] {
  return stories.flatMap((story) =>
    [...Map.groupBy(story, (piece) => piece.paragraph).values()].flatMap((pieces) =>
      paragraph(joinedFrom(pieces, 0)),
    ),
  );
}
