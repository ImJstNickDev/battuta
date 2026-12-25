import { LEAN, mix, type Point, type Stage, type Step } from "../../look/stairs";

const GAP = 6;
/** Heights are shares of the stage: the first white step, the last one, the top of the flight. */
const [LOW, LATE, HIGH] = [0.42, 0.52, 0.857];
/** What is written on the white step needs this height, and no step is higher than this above the
 * one before, in design pixels. */
const [NEED, RISE] = [350, 76];

/** The last step leaves the window: only this much of it is counted on, in design pixels. */
const SEEN = 150;

export interface Place extends Step {
  /** Where the ball or a thing stands, from the left end of its top. */
  readonly middle: number;
}

/**
 * The steps of the shop: narrow ones, as many as there are things, and a white one under the ball.
 * They are as low as they can be, because the words stand above them.
 */
export function standOf(count: number, here: number, stage: Stage, slim: number): Place[] {
  const { width, margin, d, spaced = 0 } = stage;
  const height = Math.min(stage.height, Math.max(460, 0.62 * width));
  const last = count - 1;
  // Letters stop shrinking before the drawings do, and on a phone the
  // sentences and the button take more lines.
  const more = width < 375 ? 60 : width < 480 ? 50 : 0;
  const need = NEED * (1 + 6 * spaced) * (0.72 * d + 0.28) + more;
  const low = Math.max(
    Math.min(0.75 * height, need),
    height * (LOW + ((LATE - LOW) * here) / Math.max(1, last)),
  );
  const fall = Math.min(0.082 * height, (low - 0.18 * height) / Math.max(1, here));
  const climb = Math.min(RISE * d, (HIGH * height - low) / Math.max(1, last - here));
  const heightOf = (index: number) => low + (index - here) * (index < here ? fall : climb);

  let x = margin + LEAN * heightOf(0);
  return Array.from({ length: count }, (_, index) => {
    const size =
      index === here
        ? Math.min(Math.max(330, 460 * d), width - 1.5 * margin - LEAN * low)
        : index === last
          ? width
          : slim * Math.max(1, d);
    const middle = (index === last && index !== here ? SEEN * d : size) / 2;
    const step = { x, width: size, height: heightOf(index), middle };
    x += size + GAP;
    return step;
  });
}

/** Between two flights with the same steps. */
export const between = (from: readonly Place[], to: readonly Place[], share: number): Place[] =>
  mix(from, to, share).map((step, index) => {
    const [start, end] = [from[index]?.middle ?? 0, to[index]?.middle ?? 0];
    return Object.assign(step, { middle: start + (end - start) * share });
  });

/** Where the ball touches a step, and where a thing stands. */
export const topOf = ({ x, height, middle }: Place): Point => [x - LEAN * height + middle, -height];
