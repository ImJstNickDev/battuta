/** What happened to one position of the text. */
export const UNTOUCHED = 0;
export const RIGHT = 1;
export const WRONG = 2;
/** Right now, after at least one mistake. */
export const CORRECTED = 3;

export type Mark = typeof UNTOUCHED | typeof RIGHT | typeof WRONG | typeof CORRECTED;

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Splits a text into the characters a person sees: "é" is one, however it is encoded. */
export function characters(text: string): string[] {
  return Array.from(segmenter.segment(text.normalize("NFC")), (part) => part.segment);
}

/**
 * The state of one text being typed. No DOM and no clock, so the same input
 * always gives the same result.
 */
export class Typing {
  readonly cells: readonly string[];
  readonly #marks: Mark[];
  readonly #slipped: boolean[];
  #position = 0;

  constructor(text: string) {
    this.cells = characters(text);
    this.#marks = this.cells.map(() => UNTOUCHED);
    this.#slipped = this.cells.map(() => false);
  }

  /** Index of the next character to type. */
  get position(): number {
    return this.#position;
  }

  get finished(): boolean {
    return this.#position === this.cells.length;
  }

  /** Positions that went wrong at least once, corrected or not. */
  get mistakes(): number {
    return this.#slipped.filter(Boolean).length;
  }

  mark(index: number): Mark {
    return this.#marks[index] ?? UNTOUCHED;
  }

  /** Types one character. Returns the index it landed on, or -1 when the text is over. */
  type(character: string): number {
    if (this.finished) return -1;
    const index = this.#position++;
    if (character === this.cells[index]) {
      this.#marks[index] = this.#slipped[index] ? CORRECTED : RIGHT;
    } else {
      this.#marks[index] = WRONG;
      this.#slipped[index] = true;
    }
    return index;
  }

  /** Steps back. Returns the index that is free again, or -1 at the start. */
  erase(): number {
    if (this.#position === 0) return -1;
    const index = --this.#position;
    this.#marks[index] = UNTOUCHED;
    return index;
  }

  /** Steps back over spaces and then a word. Returns the indexes that are free again. */
  eraseWord(): number[] {
    const freed: number[] = [];
    const back = (blank: boolean) => {
      while (this.#position > 0 && /\s/u.test(this.cells[this.#position - 1] ?? "") === blank) {
        freed.push(this.erase());
      }
    };
    back(true);
    back(false);
    return freed;
  }
}
