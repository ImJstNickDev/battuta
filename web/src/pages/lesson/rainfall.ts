/** What is typed in the rain, kept so that the run can be read again as any other text. */
export class Rainfall {
  /** Milliseconds between two keys: the words fall as fast as somebody types now. */
  rhythm: number;
  /** The words, or the part of them that was typed, one after the other. */
  readonly lines: string[] = [];
  readonly strokes: { key: string; at: number; hold: number }[] = [];
  /** Unix time of the first press. */
  at = 0;

  #first = 0;
  #last = 0;
  #piece = "";
  /** Strokes up to the last letter that was right. */
  #settled = 0;
  readonly #down = new Map<number, { hold: number }>();

  constructor(pace: number) {
    this.rhythm = pace;
  }

  press(key: string, wanted: string, time: number, press: number): void {
    if (this.strokes.length === 0) [this.#first, this.at] = [time, Date.now()];
    const at = Math.max(Math.round(time - this.#first), this.strokes.at(-1)?.at ?? 0);
    const stroke = { key, at, hold: 0 };
    this.strokes.push(stroke);
    this.#down.set(press, stroke);
    if (key !== wanted) return;
    if (this.#piece)
      this.rhythm += (Math.min(time - this.#last, 3 * this.rhythm) - this.rhythm) / 8;
    this.#last = time;
    this.#piece += key;
    this.#settled = this.strokes.length;
  }

  lift(press: number, hold: number): void {
    const stroke = this.#down.get(press);
    if (stroke) stroke.hold = Math.round(hold);
    this.#down.delete(press);
  }

  /** The word is taken, or it has touched the ground, or somebody gave it up. */
  leave(): void {
    // The letter that never came right is not in the text: its strokes would count for the next.
    this.strokes.splice(this.#settled);
    if (this.#piece) this.lines.push(this.#piece);
    this.#piece = "";
  }
}
