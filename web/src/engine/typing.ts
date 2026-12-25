import params from "../../../shared/params.json";
import type { Glue, Manner } from "../model";
import { read, type Reading, type Step } from "./align";

/** What happened to one position of the text. */
export const UNTOUCHED = 0;
export const RIGHT = 1;
export const WRONG = 2;
/** Right now, after at least one mistake. */
export const CORRECTED = 3;

export type Mark = typeof UNTOUCHED | typeof RIGHT | typeof WRONG | typeof CORRECTED;

/** What one press did. */
export interface Deed {
  /** The letter that it was meant for, or -1 when there was none. */
  readonly cell: number;
  /** `held` is a wrong press that did not move the ball. */
  readonly did: "right" | "wrong" | "held" | "erased";
}

/** Typed characters that have to agree with the text before a place is believed. */
const PROOF = 3;
/** So many agree nowhere by chance, nor because a word comes twice: they are believed from afar. */
const LONG_PROOF = 12;
/** Letters ahead of a waiting ball where they are looked for: a line skipped, or two. */
const FAR = 200;
/** Letters skipped or added in one go that are looked for. */
const REACH = 3;
/** Wrong presses in a row before the ball waits. */
const PATIENCE = params.typing.strayAfter;
/** Presses that a disagreement remembers. Longer ones are not slips, and nothing can explain them. */
const MEMORY = 24;

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Splits a text into the characters a person sees: "é" is one, however it is encoded. */
export function characters(text: string): string[] {
  return Array.from(segmenter.segment(text.normalize("NFC")), (part) => part.segment);
}

export const isBlank = (character: string | undefined) => character === " " || character === "\n";

/** The text and the fingers disagree since a wrong press, and nobody knows yet what happened. */
interface Doubt {
  /** The first letter in doubt. */
  readonly from: number;
  /** Its first press. */
  readonly press: number;
  /** Letters already met when it began. */
  readonly met: number;
  /** Letters judged in it: they are judged again when it is read in another way. */
  readonly judged: Set<number>;
  /** Mistakes in it, the way it is read now. */
  cost: number;
  /** Presses in a row, wrong and right. */
  wrong: number;
  right: number;
}

/** Where the fingers may be, and what that says of the presses of a doubt. */
interface Place extends Reading {
  readonly place: number;
  readonly proven: boolean;
}

/**
 * The state of one text being typed. No DOM and no clock, so the same input always gives the same
 * result. docs/architecture.md says what a mistake does in each manner.
 *
 * `text` is the lines joined by `glue`. Inside, letters are the cells that have to be typed: all
 * of them, except the indentation of code.
 */
export class Typing {
  readonly cells: readonly string[];
  readonly #manner: Manner;
  readonly #code: boolean;
  /** The cell of every letter. */
  readonly #letters: readonly number[];
  readonly #marks: Mark[];
  readonly #slipped: boolean[];
  /** Letters whose first strike has been seen. */
  readonly #judged = new Set<number>();
  readonly #presses: (Deed & { readonly key: string })[] = [];
  /** The next letter to type. */
  #at = 0;
  /** Letters met so far. Going back does not take any away. */
  #met = 0;
  #changed: number[] = [];

  /** Only in `flow`: a realignment was made here, and Backspace stops. */
  #floor = 0;
  #doubt: Doubt | undefined;
  /** Only in `flow`: the ball waits for the right key. */
  #waiting = false;
  /** Letters that are free of blame once they are erased: another one was the mistake. */
  #innocent = new Set<number>();

  constructor(text: string, manner: Manner = "stop", glue: Glue = " ") {
    this.#manner = manner;
    this.#code = glue === "\n";
    this.cells = characters(this.#code ? text : text.replaceAll("\n", glue));
    let indented = this.#code;
    this.#letters = this.cells.flatMap((cell, index) => {
      indented = this.#code && (cell === "\n" || (indented && cell === " "));
      return indented && cell === " " ? [] : [index];
    });
    this.#marks = this.cells.map(() => UNTOUCHED);
    this.#slipped = this.cells.map(() => false);
  }

  /** Index of the next character to type. */
  get position(): number {
    return this.#cell(this.#at);
  }

  get finished(): boolean {
    return this.#at === this.#letters.length;
  }

  /** Letters met so far: struck at least once, or jumped over. */
  get reached(): number {
    return this.#met;
  }

  /** Letters that went wrong at the first strike, corrected or not. */
  get mistakes(): number {
    return this.#slipped.filter(Boolean).length;
  }

  /** What every press did, as far as it is known now: a realignment reads the latest ones again. */
  get presses(): readonly Deed[] {
    return this.#presses;
  }

  mark(index: number): Mark {
    return this.#marks[index] ?? UNTOUCHED;
  }

  /** Wrong at the first strike, whatever came after. */
  slipped(index: number): boolean {
    return this.#slipped[index] ?? false;
  }

  /** The character to type after a cell. The indentation of code is jumped over. */
  after(index: number): string | undefined {
    const next = this.#letters.find((cell) => cell > index);
    return next === undefined ? undefined : this.cells[next];
  }

  /** Types one character. Returns the cells whose mark changed. */
  type(character: string): readonly number[] {
    this.#changed = [];
    // Many people end a line with Enter. Only in code is it a character of its own.
    const key = character === "\n" && !this.#code ? " " : character;
    if (this.finished) this.#note(key, "held", -1);
    else if (key === this.#wanted(this.#at)) this.#right(key);
    else if (this.#manner === "flow") this.#stray(key);
    else if (this.#manner === "word") this.#restart(key);
    else this.#hold(key);
    return this.#changed;
  }

  /** Steps back. Returns the cells whose mark changed. */
  erase(): readonly number[] {
    return this.#back(Math.max(this.#limit(), this.#at - 1));
  }

  /** Steps back over spaces and then a word. Returns the cells whose mark changed. */
  eraseWord(): readonly number[] {
    let to = this.#at;
    while (to > 0 && isBlank(this.#wanted(to - 1))) to--;
    return this.#back(Math.max(this.#limit(), this.#wordOf(to)));
  }

  #cell(letter: number): number {
    return this.#letters[letter] ?? this.cells.length;
  }

  #wanted(letter: number): string | undefined {
    return this.cells[this.#cell(letter)];
  }

  /** The first letter of the word. The blank after a word belongs to it. */
  #wordOf(letter: number): number {
    let first = letter;
    while (first > 0 && !isBlank(this.#wanted(first - 1))) first--;
    return first;
  }

  #note(key: string, did: Deed["did"], cell = this.#cell(this.#at)): void {
    this.#presses.push({ key, cell, did });
  }

  #set(letter: number, mark: Mark): void {
    const cell = this.#cell(letter);
    if (this.#marks[cell] === mark) return;
    this.#marks[cell] = mark;
    this.#changed.push(cell);
  }

  /** Only the first strike decides whether a letter slipped. */
  #judge(right: boolean): void {
    this.#met = Math.max(this.#met, this.#at + 1);
    if (this.#judged.has(this.#at)) return;
    this.#judged.add(this.#at);
    this.#doubt?.judged.add(this.#at);
    // Struck again after it was erased: from now on its mistakes are its own.
    this.#innocent.delete(this.#at);
    this.#slipped[this.#cell(this.#at)] = !right;
  }

  #strike(right: boolean): void {
    this.#judge(right);
    this.#set(this.#at, right ? this.#good(this.#at) : WRONG);
  }

  #good(letter: number): Mark {
    return this.#slipped[this.#cell(letter)] ? CORRECTED : RIGHT;
  }

  #right(key: string): void {
    this.#note(key, "right");
    this.#strike(true);
    this.#at += 1;
    if (!this.#doubt) return;
    this.#doubt.wrong = 0;
    this.#doubt.right += 1;
    if (this.#doubt.right < PROOF) return;
    this.#doubt = undefined;
    this.#waiting = false;
  }

  #hold(key: string): void {
    this.#note(key, "held");
    this.#strike(false);
  }

  #restart(key: string): void {
    const first = this.#wordOf(this.#at);
    this.#note(key, first === this.#at ? "held" : "wrong");
    this.#judge(false);
    this.#free(first);
  }

  /** Goes back to a letter: what comes after it is free again. */
  #free(to: number): void {
    // The ball may have been waiting on a wrong letter.
    for (let letter = this.#at; letter >= to; letter--) this.#set(letter, UNTOUCHED);
    this.#at = to;
  }

  /** Where Backspace has to stop. */
  #limit(): number {
    if (this.finished || this.#manner === "stop") return this.#at;
    return this.#manner === "word" ? this.#wordOf(this.#at) : this.#floor;
  }

  #back(to: number): readonly number[] {
    this.#changed = [];
    if (to === this.#at) {
      this.#note("", "erased", -1);
      return this.#changed;
    }
    this.#note("", "erased", this.#cell(to));
    if (this.#doubt) this.#innocent = this.#excused(this.#doubt);
    this.#doubt = undefined;
    this.#waiting = false;
    for (let letter = to; letter <= this.#at; letter++) {
      if (!this.#innocent.has(letter)) continue;
      this.#judged.delete(letter);
      this.#slipped[this.#cell(letter)] = false;
    }
    this.#free(to);
    return this.#changed;
  }

  // What follows is only for `flow`.

  #open(): Doubt {
    return {
      from: this.#at,
      press: this.#presses.length,
      met: this.#met,
      judged: new Set(),
      cost: 0,
      wrong: 0,
      right: 0,
    };
  }

  /** The presses of a doubt that typed something: a Backspace that did nothing is not one. */
  #since(doubt: Doubt): { readonly key: string; readonly index: number }[] {
    return this.#presses
      .slice(doubt.press)
      .map(({ key, did }, order) => ({ key, did, index: doubt.press + order }))
      .filter(({ did }) => did !== "erased");
  }

  /** A wrong press: a slip of its own, or the sign that the fingers are somewhere else. */
  #stray(key: string): void {
    this.#doubt ??= this.#open();
    const doubt = this.#doubt;
    const before = this.#presses.at(-1);
    doubt.right = 0;

    // Two keys in the wrong order.
    if (
      doubt.wrong > 0 &&
      before?.did === "wrong" &&
      before.key === this.#wanted(this.#at) &&
      key === this.#wanted(this.#at - 1)
    ) {
      doubt.wrong = 0;
      this.#note(key, "right");
      this.#strike(true);
      this.#at += 1;
      return;
    }

    doubt.cost += 1;
    this.#note(key, "wrong");
    if (this.#realign(doubt)) return;
    this.#presses.pop();

    if (doubt.wrong >= PATIENCE) this.#waiting = true;
    // A space too many between two words does not go through the next one.
    const extra = isBlank(key) && this.#wordOf(this.#at) === this.#at;
    if (this.#waiting || extra) this.#hold(key);
    else {
      this.#note(key, "wrong");
      this.#strike(false);
      this.#at += 1;
      doubt.wrong += 1;
    }
    if (this.#presses.length - doubt.press < MEMORY) return;
    // While the ball waits there is always a doubt: it is what ends the wait.
    this.#doubt = this.#waiting ? this.#open() : undefined;
  }

  /** Looks for the place where the last characters typed agree with the text, and moves there. */
  #realign(doubt: Doubt): boolean {
    const typed = this.#since(doubt).map(({ key }) => key);
    const key = typed.pop() ?? "";
    // Where the fingers are if they neither skipped nor added anything.
    const here = doubt.from + typed.length + 1;
    const held = here - this.#at - 1;
    const reach = Math.min(REACH + Math.max(0, held), Math.max(REACH, doubt.cost));
    let best = this.#ahead(doubt, typed, key);
    // Every letter of distance is a mistake: what is further away cannot be better.
    for (let away = 0; away <= reach && away < (best?.cost ?? Infinity); away++) {
      for (const place of away > 0 ? [here + away, here - away] : [here]) {
        if (place === this.#at + 1 || place <= doubt.from || place > this.#letters.length) continue;
        if (this.#wanted(place - 1) !== key) continue;
        const proven = this.#agrees([...typed, key], doubt.from, place, PROOF);
        const last = this.#letters.length;
        const ending = place === last || this.#at + 1 === last;
        if (!proven && !ending && !isBlank(key)) continue;
        const reading = read(typed, this.#between(doubt.from, place - 1));
        const { cost, steps } = reading;
        if (best && cost >= best.cost) continue;
        const believed =
          (proven && !this.#waiting && cost <= doubt.cost) ||
          (ending && (place === last ? cost === 1 && place > here : cost < doubt.cost)) ||
          ((isBlank(key) || (proven && cost <= doubt.cost)) && this.#likely(doubt, place, reading));
        if (believed) best = { place, cost, proven, steps };
      }
    }
    if (!best) return false;
    this.#move(doubt, best.place, [
      ...best.steps,
      { letter: best.place - 1 - doubt.from, did: "right" },
    ]);
    doubt.cost = best.cost;
    doubt.wrong = 0;
    if (best.proven) this.#waiting = false;
    return true;
  }

  /** Whoever goes on without looking at the screen leaves the waiting ball far behind. */
  #ahead(doubt: Doubt, typed: readonly string[], key: string): Place | undefined {
    if (!this.#waiting || typed.length < LONG_PROOF) return undefined;
    const end = Math.min(this.#letters.length, this.#at + FAR);
    for (let place = this.#at + LONG_PROOF; place <= end; place++) {
      if (!this.#agrees([...typed, key], doubt.from, place, LONG_PROOF)) continue;
      return { ...read(typed, this.#between(doubt.from, place - 1)), place, proven: true };
    }
    return undefined;
  }

  #between(from: number, to: number): string[] {
    return this.#letters.slice(from, to).map((cell) => this.cells[cell] ?? "");
  }

  /** Whether the last characters typed, as many as the proof needs, are the ones before a place. */
  #agrees(typed: readonly string[], from: number, place: number, proof: number): boolean {
    if (place < proof) return false;
    for (let back = 1; back <= proof; back++) {
      const order = typed.length - back;
      const earlier = from + order;
      // Before the disagreement, what was typed is what the text says.
      const key = order >= 0 ? typed[order] : this.#kept(earlier) ? this.#wanted(earlier) : "";
      if (key !== this.#wanted(place - back)) return false;
    }
    return true;
  }

  #kept(letter: number): boolean {
    const mark = this.mark(this.#cell(letter));
    return mark === RIGHT || mark === CORRECTED;
  }

  /**
   * For a proof that is weak: a space, which ends a word whose last letters are missing or that had
   * one too many, or three letters after rubbish, which are often found somewhere by chance. They
   * jump over letters only if most of the way was typed, so that no hand runs through the text.
   */
  #likely(doubt: Doubt, place: number, { cost, steps }: Reading): boolean {
    if (place <= this.#at) return cost <= doubt.cost;
    let right = steps.filter(({ did }) => did === "right").length + 1;
    for (let letter = this.#wordOf(doubt.from); letter < doubt.from; letter++) {
      if (this.#kept(letter)) right += 1;
    }
    return cost < right;
  }

  /** Reads the disagreement again as if the fingers had always been going to that place. */
  #move(doubt: Doubt, place: number, steps: readonly Step[]): void {
    const since = this.#since(doubt);
    const arrived = new Set<number>();
    const late = new Set<number>();
    steps.forEach(({ letter, did }, order) => {
      if (did === "right") arrived.add(doubt.from + letter);
      if (did === "held") late.add(doubt.from + letter);
      const press = since[order];
      if (!press) return;
      const cell = this.#cell(doubt.from + letter);
      this.#presses[press.index] = { key: press.key, cell, did };
    });
    const end = Math.max(place - 1, this.#at);
    for (let letter = doubt.from; letter <= end; letter++) {
      const there = arrived.has(letter);
      if (doubt.judged.has(letter) || !this.#judged.has(letter)) {
        this.#slipped[this.#cell(letter)] = letter < place && (!there || late.has(letter));
        if (letter < place) {
          this.#judged.add(letter);
          doubt.judged.add(letter);
        } else this.#judged.delete(letter);
      }
      this.#set(letter, letter >= place ? UNTOUCHED : there ? this.#good(letter) : WRONG);
    }
    this.#met = Math.max(doubt.met, place);
    this.#at = place;
    this.#floor = place;
  }

  /**
   * Whoever goes back to correct a slip has often typed other letters after it: the ones that
   * only came too early, or too late, were not mistakes.
   */
  #excused(doubt: Doubt): Set<number> {
    const typed = this.#since(doubt).map(({ key }) => key);
    const here = doubt.from + typed.length;
    let { cost } = doubt;
    let innocent = new Set<number>();
    for (let place = Math.max(doubt.from, here - REACH); place <= here + REACH; place++) {
      const reading = read(typed, this.#between(doubt.from, place));
      if (reading.cost >= cost) continue;
      cost = reading.cost;
      const guilty = new Set(Array.from({ length: place - doubt.from }, (_, letter) => letter));
      for (const { letter, did } of reading.steps) if (did === "right") guilty.delete(letter);
      for (const { letter, did } of reading.steps) if (did === "held") guilty.add(letter);
      innocent = new Set();
      for (const letter of doubt.judged) {
        if (!guilty.has(letter - doubt.from)) innocent.add(letter);
      }
    }
    return innocent;
  }
}
