/** What can be read in one stop, once it is typed. */
import { characters } from "../../src/engine/typing";

export interface Stroke {
  /** Time of the key press, in milliseconds. */
  readonly at: number;
  /** Position in the text. */
  readonly index: number;
  /** Missing when the key was Backspace. */
  readonly typed?: string;
}

export interface Run {
  readonly lines: readonly string[];
  readonly strokes: readonly Stroke[];
}

export interface Score {
  /** Right at the first strike, out of 100. */
  readonly accuracy: number;
  /** Keystrokes a minute. */
  readonly speed: number;
  /** One for every letter right at the first strike, and how many letters there were. */
  readonly points: number;
  readonly typed: number;
  /** One thing to try the next time, or nothing worth saying. */
  readonly advice: string;
  /** Only in the rain: the words that did not touch the ground. */
  readonly words?: { readonly taken: number; readonly all: number };
}

/** The characters of a text: lines are joined by the space that ends each of them. */
const cellsOf = (lines: readonly string[]) => characters(lines.join(" "));

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

export function read({ lines, strokes }: Run): Score {
  const cells = cellsOf(lines);
  const slipped = new Set<number>();
  const reached = new Set<number>();
  /** Times that ended in a right key at the first try. */
  const clean: number[] = [];
  let correcting = 0;

  strokes.forEach(({ at, index, typed }, order) => {
    const before = strokes[order - 1];
    const interval = before ? at - before.at : 0;
    const again = slipped.has(index) || (before !== undefined && before.typed === undefined);
    if (typed !== undefined) reached.add(index);
    if (typed !== undefined && typed !== cells[index]) slipped.add(index);
    if (typed === cells[index] && !again) clean.push(interval);
    else correcting += interval;
  });

  const seconds = ((strokes.at(-1)?.at ?? 0) - (strokes[0]?.at ?? 0)) / 1000;
  const points = reached.size - slipped.size;
  const pace = median(clean);
  const waits = clean.reduce((sum, time) => sum + (time > Math.max(3 * pace, 800) ? time : 0), 0);
  const minute = 60 / Math.max(1, seconds * 1000);
  const lost = { corrections: correcting * minute, pauses: waits * minute };

  return {
    // Rounded down: 100 is only for a text without mistakes.
    accuracy: Math.floor((100 * points) / Math.max(1, reached.size)),
    speed: Math.round(reached.size / Math.max(seconds / 60, 1 / 60)),
    points,
    typed: reached.size,
    advice: adviceFor(lost),
  };
}

function adviceFor({ corrections, pauses }: Record<"corrections" | "pauses", number>): string {
  const seconds = Math.round(Math.max(corrections, pauses));
  if (seconds < 4) return "";
  return corrections > pauses
    ? `L’ultima volta hai perso ${seconds} secondi ogni minuto a correggere: parti un po’ più piano.`
    : `L’ultima volta ${seconds} secondi ogni minuto erano pause: leggi una parola più avanti di quella che scrivi.`;
}
