/**
 * Only for tests: people whose weaknesses are known, who practise for a week. The amounts are made
 * up, so that nobody takes them for measures of real people.
 */
import params from "../../../shared/params.json" with { type: "json" };
import { scoreOf } from "../engine/replay";
import { characters, isBlank, Typing } from "../engine/typing";
import { pick, type Random } from "../engine/typist";
import { ERASE, type Manner, type Run, type Stroke } from "../model";
import type { Numbers } from "./run";
import type { Hand, Reach } from "./times";

export interface Person {
  /** Milliseconds for a letter inside a word. */
  readonly pace: number;
  /** How far the presses of one pair are from each other, as a logarithm. */
  readonly spread: number;
  /** Times the pace, at the beginning of a word, for a mark, for a digit, for a space. */
  readonly starts: number;
  readonly marks: number;
  readonly digits: number;
  readonly space: number;
  /** What Shift adds, in times the pace. */
  readonly shift: number;
  /** Mistakes for each letter. */
  readonly slips: number;
  /** Letters typed after a mistake, as a rule, before noticing it. */
  readonly late: number;
  /** Times the pace, for pairs of letters: everybody has some of their own. */
  readonly own: ReadonlyMap<string, number>;
  /** Times the pace, for every letter of some words. */
  readonly words?: ReadonlyMap<string, number>;
  /** Times the pace at the end of a text, when it is another than at its beginning. */
  readonly tired?: number;
}

const bell = (random: Random) =>
  Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const between = (random: Random, low: number, high: number) => low + (high - low) * random();

const LETTERS = characters("abcdefghijklmnopqrstuvwxyzàèéìòù");
/** Everybody has slower pairs, but beyond this somebody would call it a weakness. */
const SLOWEST = 1.3;

/** Somebody like anybody else: nothing about them stands out. */
export function anybody(random: Random): Person {
  const own = new Map<string, number>();
  for (const second of LETTERS) {
    const letter = Math.exp(0.07 * bell(random));
    for (const first of LETTERS) {
      own.set(first + second, Math.min(letter * Math.exp(0.17 * bell(random)), SLOWEST));
    }
  }
  return {
    pace: Math.exp(between(random, Math.log(140), Math.log(700))),
    spread: between(random, 0.3, 0.42),
    starts: between(random, 1.15, 1.7),
    marks: between(random, 1.2, 1.9),
    digits: between(random, 1.4, 2.1),
    space: between(random, 0.8, 1.1),
    shift: between(random, 0.5, 1),
    slips: between(random, 0.01, 0.04),
    late: between(random, 0.6, 2),
    own,
  };
}

const movement = (from: Reach | undefined, to: Reach | undefined): number => {
  if (!from || !to) return 1;
  if (from.row === to.row && from.lane === to.lane) return 0.9;
  if (from.finger === to.finger) return 1.3;
  return from.finger < 5 === to.finger < 5 ? 1.05 : 0.9;
};

/** The same person, that much slower at some pairs. */
export const slowerAt = (person: Person, times: number, at: (pair: string) => boolean): Person => ({
  ...person,
  own: new Map([...person.own].map(([pair, own]) => [pair, at(pair) ? times : own])),
});

/** Types a text to its end. `mood` is how slow they are today, 1 as a rule. */
function typeOut(
  random: Random,
  person: Person,
  hand: Hand,
  text: string,
  manner: Manner,
  mood = 1,
): Stroke[] {
  const typing = new Typing(text, manner);
  const { cells } = typing;
  const strokes: Stroke[] = [];
  const inWord = cells.map(() => 1);
  for (const { 0: word, index } of person.words ? text.matchAll(/\p{L}+/gu) : [])
    inWord.fill(person.words?.get(word) ?? 1, index, index + word.length);
  let at = 0;
  const press = (key: string, times: number) => {
    const noise = person.spread * bell(random);
    const tired = 1 + (((person.tired ?? 1) - 1) * typing.position) / cells.length;
    const pace = person.pace * mood * tired * times;
    if (strokes.length > 0) at += Math.max(15, pace * Math.exp(noise));
    strokes.push({ key, at: Math.round(at), hold: Math.round(between(random, 70, 130)) });
    if (key === ERASE) typing.erase();
    else typing.type(key);
  };
  const strike = (cell: number, key = cells[cell] ?? "") => {
    const [character = "", before = " "] = [cells[cell], cells[cell - 1]];
    let times = 1;
    const small = character.toLowerCase();
    if (isBlank(character)) times = person.space;
    else if (/\p{Nd}/u.test(character)) times = person.digits;
    else if (!/\p{L}/u.test(character)) times = person.marks;
    else {
      times = isBlank(before)
        ? person.starts
        : movement(hand(before).at(-1), hand(small).at(-1)) *
          (person.own.get(before.toLowerCase() + small) ?? 1);
      if (small !== character) times += person.shift;
      // Now and then the mind is somewhere else.
      if (random() < 0.01) times *= 3;
    }
    press(key, times * (inWord[cell] ?? 1));
  };

  while (!typing.finished) {
    const cell = typing.position;
    if (random() >= person.slips || cell >= cells.length - 2) {
      strike(cell);
      continue;
    }
    const kind = pick(random, ["key", "key", "skip", "extra", "double", "swap"]);
    let next = cell + 1;
    if (kind === "skip") next = cell + 2;
    if (kind === "key" || kind === "extra") {
      strike(cell, pick(random, characters("asdfghjklertyuiopcvbnm")));
    } else if (kind === "double" && cell > 0) strike(cell, cells[cell - 1]);
    else if (kind === "swap" || kind === "skip") strike(cell, cells[cell + 1]);
    if (kind === "extra" || kind === "double") press(cells[cell] ?? "", 0.8);
    if (kind === "swap") {
      press(cells[cell] ?? "", 0.8);
      next = cell + 2;
    }
    // They go on until they notice, then stop for a moment.
    while (random() < person.late / (1 + person.late) && next < cells.length - 1) strike(next++);
    if (typing.finished) break;
    const pause = 300 / person.pace;
    if (manner !== "flow") {
      const stuck = typing.position;
      press(cells[stuck] ?? "", 1 + pause);
      continue;
    }
    for (let back = 0, here = -1; typing.position > cell && here !== typing.position; back++) {
      here = typing.position;
      press(ERASE, back === 0 ? 1 + pause : 0.7);
    }
  }
  return strokes;
}

interface Habit {
  readonly days?: number;
  readonly runs?: number;
  readonly manner?: Manner;
  /** Days after the first one. */
  readonly from?: number;
  /** Times their usual speed. */
  readonly faster?: number;
}

/** What they typed in some days, a few runs in each: `lines` gives the text of every run. */
export function practice(
  random: Random,
  person: Person,
  hand: Hand,
  lines: () => readonly string[],
  { days = 6, runs = 4, manner = "stop", from = 0, faster = 1 }: Habit = {},
): { readonly run: Run; readonly strokes: Stroke[] }[] {
  const typed = [];
  for (let day = from; day < from + days; day++) {
    const today = Math.exp(0.04 * bell(random)) / faster;
    for (let index = 0; index < runs; index++) {
      const text = lines();
      const mood = today * Math.exp(0.06 * bell(random));
      const strokes = typeOut(random, person, hand, text.join(" "), manner, mood);
      const at = Date.UTC(2026, 0, 1 + day, 18, 10 * index);
      typed.push({
        run: {
          id: `${day}-${index}`,
          at,
          day: new Date(at).toISOString().slice(0, 10),
          place: "text:own",
          language: "it",
          layout: "it-linux",
          lines: text,
          glue: " " as const,
          manner,
          score: scoreOf(text.join(" "), manner, strokes),
          grain: 1,
        },
        strokes,
      });
    }
  }
  return typed;
}

/** The latest runs on a keyboard: enough to say something, and not what somebody was months ago. */
export function recentOf(numbers: readonly Numbers[], layout: string): Numbers[] {
  const latest: Numbers[] = [];
  let typed = 0;
  for (const one of numbers.toSorted((a, b) => b.at - a.at)) {
    if (one.layout !== layout) continue;
    if (typed >= params.metrics.recent) break;
    latest.push(one);
    if (one.sort !== "paced") typed += one.typed;
  }
  return latest.toReversed();
}
