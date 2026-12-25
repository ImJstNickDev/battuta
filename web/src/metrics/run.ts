/**
 * What one run says, small enough to be kept: later numbers are sums of these, and no key log is
 * read twice. docs/research/metrics.md says which numbers mean something, and why.
 */
import params from "../../../shared/params.json" with { type: "json" };
import { replay } from "../engine/replay";
import { characters, isBlank } from "../engine/typing";
import type { Run, Stroke } from "../model";

const rules = params.metrics;

/** Where time goes beyond the usual pace of a person. */
export const CAUSES = [
  "mistakes",
  "letters",
  "starts",
  "hesitations",
  "marks",
  "space",
  "capitals",
] as const;
export type Cause = (typeof CAUSES)[number];

/** `key` is another key than the right one: only a keyboard can tell whether it is a neighbour. */
export const MISTAKES = ["key", "skipped", "added", "doubled", "swapped", "capital"] as const;
export type Mistake = (typeof MISTAKES)[number];

/**
 * What a run is good for. `text` is real language with the whole alphabet: it says how fast
 * somebody is. `practice` is everything else, which still tells slow letters from fast ones. In
 * `paced` runs the game sets the time: only its mistakes mean something.
 */
export type Sort = "text" | "practice" | "paced";

/** How many presses, and the milliseconds that they took beyond the usual pace, all together. */
export type Lost = readonly [presses: number, ms: number];

export interface Numbers {
  /** Version of the rules: whoever kept other ones works them out again. */
  readonly version: 2;
  /** Id of its run, or the period that was summed. */
  readonly id: string;
  readonly at: number;
  readonly day: string;
  readonly layout: string;
  readonly sort: Sort;
  readonly typed: number;
  readonly right: number;
  readonly kept: number;
  /** Every press of a letter, right or wrong: without Backspace. */
  readonly pressed: number;
  readonly time: number;
  /** How far the text went and how long that took, for each quarter of it. Empty when it is short. */
  readonly quarters: readonly (readonly [letters: number, ms: number])[];
  /** Milliseconds for a letter inside a word, the middle one; 0 when there were too few. */
  readonly pace: number;
  /** Only with a pace. */
  readonly lost?: Readonly<Record<Cause, Lost>>;
  /** Two letters in the wrong order are one mistake, even when the ball stopped at both. */
  readonly mistakes: Readonly<Record<Mistake, number>>;
  /** Another key instead of the right one. */
  readonly wrong: readonly (readonly [wanted: string, typed: string, times: number])[];
  /**
   * Mistakes that somebody noticed: the presses that came before that, and the milliseconds. Whoever
   * went away for a while is not slow at noticing: long pauses are cut, as in the score.
   */
  readonly noticed: readonly [times: number, presses: number, ms: number];
  /**
   * Letters typed right after another one, inside a word. `logs` sums the logarithms of their times,
   * each divided by the pace: 0 is the usual time, above it is slower.
   */
  readonly pairs: readonly (readonly [
    first: string,
    second: string,
    presses: number,
    logs: number,
  ])[];
  /**
   * `strikes` counts every time that a character was met. Only what is not a small letter has its
   * time here: the letters have theirs in `pairs`.
   */
  readonly letters: readonly (readonly [
    letter: string,
    strikes: number,
    slips: number,
    presses: number,
    logs: number,
  ])[];
  /**
   * Words of real language typed without a mistake, in small letters. The logarithms are as those of
   * `pairs`: apart for the first letter, which has its own usual time, and for the others.
   */
  readonly words: readonly (readonly [
    word: string,
    times: number,
    start: number,
    inside: number,
  ])[];
  /** The presses of `pairs`, all together: how far they are from each other. */
  readonly spread: readonly [presses: number, logs: number, squares: number];
  /** Only with a fine clock: presses, those that began before the last key was up, time down. */
  readonly touch?: readonly [presses: number, overlapping: number, down: number];
}

/** Presses faster than this are two keys struck together. */
const TOGETHER = 20;
/** Presses after which nobody can say that a mistake was noticed. */
const BLIND = 40;
/** Parts of a run, to see whether somebody slows down. */
const QUARTERS = 4;

const isLetter = (character: string) => /^\p{L}/u.test(character);
export const isCapital = (character: string) =>
  isLetter(character) && character !== character.toLowerCase();

const round = (number: number) => Math.round(number * 1000) / 1000;

export function middleOf(numbers: readonly number[]): number {
  const sorted = numbers.toSorted((a, b) => a - b);
  const half = sorted.length / 2;
  return ((sorted[Math.ceil(half) - 1] ?? 0) + (sorted[Math.floor(half)] ?? 0)) / 2;
}

type Kind = Exclude<Cause, "mistakes" | "hesitations">;

function kindOf(character: string, before: string | undefined): Kind {
  if (isBlank(character)) return "space";
  if (!isLetter(character)) return "marks";
  if (isCapital(character)) return "capitals";
  return isBlank(before) ? "starts" : "letters";
}

/** Rows while they are being added up, each looked up by its first columns. */
type Open<Row> = { -readonly [Column in keyof Row]: Row[Column] };
export type PairRow = Open<Numbers["pairs"][number]>;
export type LetterRow = Open<Numbers["letters"][number]>;
export type WrongRow = Open<Numbers["wrong"][number]>;
export type WordRow = Open<Numbers["words"][number]>;

export function addPair(rows: Map<string, PairRow>, ...added: PairRow): void {
  const [first, second, presses, logs] = added;
  const row = rows.get(first + second);
  if (!row) return void rows.set(first + second, added);
  row[2] += presses;
  row[3] += logs;
}

export function addLetter(rows: Map<string, LetterRow>, ...added: LetterRow): void {
  const [letter, strikes, slips, presses, logs] = added;
  const row = rows.get(letter);
  if (!row) return void rows.set(letter, added);
  row[1] += strikes;
  row[2] += slips;
  row[3] += presses;
  row[4] += logs;
}

export function addWrong(rows: Map<string, WrongRow>, ...added: WrongRow): void {
  const [wanted, typed, times] = added;
  const row = rows.get(wanted + typed);
  if (row) row[2] += times;
  else rows.set(wanted + typed, added);
}

export function addWord(rows: Map<string, WordRow>, ...added: WordRow): void {
  const [word, times, start, inside] = added;
  const row = rows.get(word);
  if (!row) return void rows.set(word, added);
  row[1] += times;
  row[2] += start;
  row[3] += inside;
}

export const noLost = (): Record<Cause, Open<Lost>> => ({
  mistakes: [0, 0],
  letters: [0, 0],
  starts: [0, 0],
  hesitations: [0, 0],
  marks: [0, 0],
  space: [0, 0],
  capitals: [0, 0],
});

export const noMistakes = (): Record<Mistake, number> => ({
  key: 0,
  skipped: 0,
  added: 0,
  doubled: 0,
  swapped: 0,
  capital: 0,
});

export function numbersOf(
  run: Omit<Run, "keys" | "place" | "language">,
  sort: Sort,
  typed: readonly Stroke[],
): Numbers {
  const text = run.lines.join(run.glue);
  // In prose Enter is as good as a space, for the engine and for the kinds of mistake.
  const strokes =
    run.glue === "\n"
      ? typed
      : typed.map((stroke) => (stroke.key === "\n" ? { ...stroke, key: " " } : stroke));
  const { presses, slipped } = replay(text, run.manner, strokes, run.glue);
  const flow = run.manner === "flow";
  const cells = characters(run.glue === "\n" ? text : text.replaceAll("\n", run.glue));

  // Every press belongs to one cause, so that the parts add up to the time of the run. A clean one
  // is the first strike of a letter, right, after another right one.
  const clean: { cell: number; kind: Kind; ms: number; alone: boolean }[] = [];
  let [troubled, trouble, lettersInTrouble] = [0, 0, 0];
  const struck = new Set<number>();
  /** When every press came, without the part of each pause that is too long to count. */
  const times: number[] = [];
  let now = 0;
  presses.forEach(({ cell, did, stroke }, index) => {
    const before = presses[index - 1];
    const fresh = did !== "erased" && cell >= 0 && !struck.has(cell);
    if (fresh) struck.add(cell);
    const pause = stroke.at - (before ?? { stroke }).stroke.at;
    const ms = Math.min(Math.max(pause, 0), params.typing.longestPause);
    times.push((now += ms));
    if (!before) return;
    if (fresh && did === "right" && before.did === "right") {
      const character = cells[cell] ?? "";
      const alone = cell !== before.cell + 1;
      clean.push({ cell, kind: kindOf(character, cells[cell - 1]), ms, alone });
    } else {
      troubled += 1;
      trouble += ms;
      if (fresh) lettersInTrouble += 1;
    }
  });

  const inWords = clean.filter(({ kind }) => kind === "letters");
  const pace = inWords.length < rules.inWord ? 0 : middleOf(inWords.map(({ ms }) => ms));

  const lost = noLost();
  lost.mistakes = [troubled, trouble - lettersInTrouble * pace];
  const letters = new Map<string, LetterRow>();
  const pairs = new Map<string, PairRow>();
  let [timed, logs, squares] = [0, 0, 0];
  const longest = Math.max(rules.longest * pace, rules.stop);
  /** Of the clean presses, each at its cell. */
  const slowness = new Map<number, number>();
  for (const { cell, kind, ms, alone } of clean) {
    const stopped = ms > (kind === "letters" ? rules.hesitation * pace : longest);
    const cause = lost[stopped ? "hesitations" : kind];
    cause[0] += 1;
    cause[1] += ms - pace;
    if (pace === 0) continue;
    // A pause says that something was hard, not how hard: beyond a point it counts the same.
    const most = kind === "letters" ? rules.longest * pace : longest;
    const log = Math.log(Math.min(Math.max(ms, TOGETHER), most) / pace);
    if (!alone) slowness.set(cell, log);
    if (kind === "starts") continue;
    const character = cells[cell] ?? "";
    if (kind !== "letters") addLetter(letters, character, 0, 0, 1, log);
    const before = cells[cell - 1] ?? "";
    if (kind !== "letters" || alone || !isLetter(before) || isCapital(before)) continue;
    addPair(pairs, before, character, 1, log);
    timed += 1;
    logs += log;
    squares += log * log;
  }

  const mistakes = noMistakes();
  const wrong = new Map<string, WrongRow>();
  const noticed: [number, number, number] = [0, 0, 0];
  let looked = 0;
  slipped.forEach((slip, cell) => {
    if (slip || struck.has(cell)) addLetter(letters, cells[cell] ?? "", 1, slip ? 1 : 0, 0, 0);
  });
  for (const { cell, kind, from, key } of slipsOf(presses, cells, slipped, flow)) {
    mistakes[kind] += 1;
    if (kind === "key") addWrong(wrong, cells[cell] ?? "", key, 1);
    // More than one letter goes wrong before somebody looks up: they notice once.
    if (from < looked) continue;
    const reaction = reactionTo(presses, cell, from, flow);
    if (reaction === undefined) continue;
    looked = reaction;
    noticed[0] += 1;
    noticed[1] += reaction - from - 1;
    noticed[2] += (times[reaction] ?? 0) - (times[from] ?? 0);
  }

  const words = new Map<string, WordRow>();
  if (sort === "text")
    for (const [from, to] of wordsIn(cells)) {
      const [start, ...others] = cells.slice(from, to).map((_, at) => slowness.get(from + at));
      if (start === undefined || others.includes(undefined)) continue;
      const inside = others.reduce<number>((sum, log) => sum + (log ?? 0), 0);
      addWord(words, cells.slice(from, to).join(""), 1, start, inside);
    }

  const { id, at, day, layout, score } = run;
  return {
    version: 2,
    id,
    at,
    day,
    layout,
    sort,
    typed: score.typed,
    right: score.right,
    kept: score.kept,
    pressed: presses.filter(({ did }) => did !== "erased").length,
    time: score.time,
    quarters: quartersOf(presses, times),
    pace: round(pace),
    ...(pace > 0 && { lost }),
    mistakes,
    wrong: [...wrong.values()],
    noticed,
    pairs: [...pairs.values()].map(([first, second, count, sum]) => [
      first,
      second,
      count,
      round(sum),
    ]),
    letters: [...letters.values()].map(([letter, strikes, slips, count, sum]) => [
      letter,
      strikes,
      slips,
      count,
      round(sum),
    ]),
    words: [...words.values()].map(([word, count, start, inside]) => [
      word,
      count,
      round(start),
      round(inside),
    ]),
    spread: [timed, round(logs), round(squares)],
    ...(run.grain <= rules.fineClock && { touch: touchOf(strokes, presses) }),
  };
}

type Presses = ReturnType<typeof replay>["presses"];

/** From the first letter to the last, by the letters and not by the clock: each part is as long. */
function quartersOf(presses: Presses, times: readonly number[]): Numbers["quarters"] {
  /** Each letter further on than all the others before it, and when it came. */
  const met: (readonly [cell: number, at: number])[] = [];
  presses.forEach(({ cell }, index) => {
    if (cell > (met.at(-1)?.[0] ?? -1)) met.push([cell, times[index] ?? 0]);
  });
  const [first] = met;
  const last = met.at(-1);
  if (!first || !last || last[0] - first[0] < rules.along.letters) return [];
  let before = first;
  return Array.from({ length: QUARTERS }, (_, index) => {
    const end = first[0] + ((last[0] - first[0]) * (index + 1)) / QUARTERS;
    const next = met.find(([cell]) => cell >= end) ?? last;
    const quarter = [next[0] - before[0], next[1] - before[1]] as const;
    before = next;
    return quarter;
  });
}

/** Where the words of three small letters or more begin and end. Not `l’amico`: it is two. */
function wordsIn(cells: readonly string[]): (readonly [from: number, to: number])[] {
  const found: [number, number][] = [];
  let from = 0;
  const end = (to: number) => {
    const plain = cells.slice(from, to).every((cell) => isLetter(cell) && !isCapital(cell));
    if (to - from >= 3 && plain) found.push([from, to]);
  };
  cells.forEach((cell, at) => {
    if (!isBlank(cell)) return;
    // A mark after a word is not a part of it.
    end(/^[.,;:!?]$/u.test(cells[at - 1] ?? "") ? at - 1 : at);
    from = at + 1;
  });
  end(/^[.,;:!?]$/u.test(cells.at(-1) ?? "") ? cells.length - 1 : cells.length);
  return found;
}

/** One mistake: where, which, and the press that made it. */
export interface Slip {
  readonly cell: number;
  readonly kind: Mistake;
  readonly from: number;
  readonly key: string;
}

/** The mistakes of a run, one by one, in the order of the text. */
export function slipsOf(
  presses: Presses,
  cells: readonly string[],
  slipped: readonly boolean[],
  flow: boolean,
): Slip[] {
  /** The press that met each letter first. */
  const firstPress = new Map<number, number>();
  /** The same for wrong ones: a letter erased by the way can be right first, and wrong later. */
  const firstWrong = new Map<number, number>();
  presses.forEach(({ cell, did }, index) => {
    if (did !== "erased" && cell >= 0 && !firstPress.has(cell)) firstPress.set(cell, index);
    if ((did === "wrong" || did === "held") && !firstWrong.has(cell)) firstWrong.set(cell, index);
  });
  const met = [...firstPress.keys()].toSorted((a, b) => a - b);
  /** Two letters were swapped, and the ball stopped at both: this press is the same mistake. */
  let echo = -1;
  return slipped.flatMap((slip, cell) => {
    if (!slip) return [];
    const index = firstWrong.get(cell) ?? firstPress.get(cell);
    // Never struck, or struck after a later one: the fingers went over it.
    const later = met.find((other) => other > cell);
    const after = later === undefined ? undefined : firstPress.get(later);
    const jumped = index === undefined || (after !== undefined && after < index);
    const from = jumped ? after : index;
    if (from === undefined || from === echo) return [];
    const kind = jumped ? "skipped" : mistakeOf(presses, cells, cell, from, flow);
    if (kind === "swapped" && !flow) {
      echo = from + 2;
      // A doubled letter hides it until the next one.
      for (let next = cell + 1; cells[next] === cells[next + 1]; next++) echo += 1;
    }
    return [{ cell, kind, from, key: presses[from]?.stroke.key ?? "" }];
  });
}

/** What went wrong at a letter that was struck, from the keys around its first strike. */
function mistakeOf(
  presses: Presses,
  cells: readonly string[],
  cell: number,
  at: number,
  flow: boolean,
): Mistake {
  const wanted = cells[cell] ?? "";
  const press = presses[at];
  const next = presses[at + 1];
  const key = press?.stroke.key ?? "";
  // The right key can be one too many. Or it was right, then erased, and the second time the
  // fingers went over it.
  if (key === wanted) return press?.did === "held" ? "added" : "skipped";
  if (key.toLowerCase() === wanted.toLowerCase()) return "capital";
  // The right key came too soon after it to be a correction: it was already on its way. When the
  // text goes on, the engine has found that out by itself.
  const right = next?.did === "right" && next.stroke.key === wanted;
  const coming = right && (flow || next.stroke.at - (press?.stroke.at ?? 0) < rules.inFlight);
  // Slow hands swap letters too: they go on with the third one, as if the second had been typed.
  const third = presses[at + 2];
  const onward = right && third?.did === "held" && third.stroke.key === cells[cell + 2];
  if (key === cells[cell + 1]) return coming || onward ? "swapped" : "skipped";
  if (key === cells[cell - 1]) return "doubled";
  return flow ? (press?.did === "held" ? "added" : "key") : coming ? "added" : "key";
}

/** The press with which somebody answered to a mistake, unless they never did. */
function reactionTo(
  presses: Presses,
  cell: number,
  from: number,
  flow: boolean,
): number | undefined {
  const end = Math.min(presses.length, from + BLIND);
  for (let index = from + 1; index < end; index++) {
    const press = presses[index];
    // Whoever types on without looking hits the right key by chance, but not twice in a row.
    if (!flow && press?.did === "right" && (presses[index + 1]?.did ?? "right") === "right") {
      const ms = press.stroke.at - (presses[from]?.stroke.at ?? 0);
      // It was already on its way, so it says nothing about noticing.
      return index === from + 1 && ms < rules.inFlight ? undefined : index;
    }
    if (!flow || press?.did !== "erased") continue;
    // It may be about another mistake, further on.
    let back = index;
    while (presses[back]?.did === "erased" && (presses[back]?.cell ?? -1) > cell) back++;
    return presses[back]?.did === "erased" ? index : undefined;
  }
  return undefined;
}

function touchOf(
  strokes: readonly Stroke[],
  presses: Presses,
): readonly [presses: number, overlapping: number, down: number] {
  let [count, overlapping, down] = [0, 0, 0];
  strokes.forEach(({ at, hold }, index) => {
    const next = strokes[index + 1];
    if (hold === 0 || !next || presses[index]?.did !== "right") return;
    if (presses[index + 1]?.did !== "right") return;
    count += 1;
    down += hold;
    if (at + hold > next.at) overlapping += 1;
  });
  return [count, overlapping, round(down)];
}
