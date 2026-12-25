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

/** The strip of the sky where a word falls. All of them fall along the same slope. */
export interface Lane {
  readonly left: number;
  readonly right: number;
  /** Milliseconds before it starts, and until it lands from there. */
  readonly wait: number;
  readonly time: number;
  /** Which of the places asked for it has. */
  readonly turn: number;
}

/**
 * Two words, one over the other, cannot be read. Where the strip of a new one is not free, it
 * waits, and falls more slowly, so that it stays `near` behind the others: a share of the way down.
 * Of all the places it takes the one where it lands first, and of equal ones the first.
 */
export function laneFor(
  lefts: readonly number[],
  { width, time, near }: { width: number; time: number; near: number },
  others: readonly (Lane & { readonly passed: number })[],
): Lane {
  const lanes = lefts.map((left, turn): Lane => {
    const right = left + width;
    let [wait, slowest] = [0, time];
    const met = others.filter((other) => left < other.right && other.left < right);
    for (const other of met) wait = Math.max(wait, other.wait + near * other.time - other.passed);
    for (const other of met) {
      const landing = other.wait + other.time - other.passed;
      slowest = Math.max(slowest, (landing - wait) / (1 - near));
    }
    return { left, right, wait, time: slowest, turn };
  });
  return lanes.reduce((best, lane) =>
    lane.wait + lane.time < best.wait + best.time ? lane : best,
  );
}
