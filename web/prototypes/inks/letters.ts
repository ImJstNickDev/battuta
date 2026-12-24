/**
 * Our own letters, drawn for the size at which the alphabet shows them.
 *
 * They are made of strokes that run up and across, joined by round corners. A
 * wider letter moves its strokes apart and keeps their thickness, so it can take
 * any time without looking stretched. Units are thousandths of the type size,
 * with `y` growing upwards from the base line.
 */
type Point = readonly [x: number, y: number];

const X_HEIGHT = 560;
const CAPITAL = 740;
/** From the base line to the top of the tallest letters. */
export const ASCENDER = 770;
const DESCENDER = -185;
/** Height of a line of letters. */
export const HEIGHT = ASCENDER - DESCENDER;
/** White on each side of a letter. */
export const SIDE = 20;
/** How square a corner is: 0.55 would be a circle, 1 a right angle. */
const SQUARE = 0.68;

interface Pen {
  /** Thickness of the strokes that go up. */
  readonly up: number;
  /** Thickness of the strokes that go across. */
  readonly across: number;
}

const at = ([x, y]: Point) => `${Math.round(x)} ${Math.round(ASCENDER - y)}`;
const towards = ([x, y]: Point, [toX, toY]: Point, share: number): Point => [
  x + (toX - x) * share,
  y + (toY - y) * share,
];

/** Radius of a corner, in the middle of the stroke. */
interface Round {
  readonly x: number;
  readonly y: number;
  /** Where a stem goes on: square outside, and just softened inside. */
  readonly flush?: boolean;
}

/** The two ends of a round corner, along its sides. */
interface Corner {
  readonly point: Point;
  readonly from: Point;
  readonly to: Point;
}

/** The same corner, met from the other side. */
const flip = (corner: Corner | undefined): Corner | undefined =>
  corner && { point: corner.point, from: corner.to, to: corner.from };

/** One side of a stroke. */
function side(points: readonly Point[], corners: readonly (Corner | undefined)[]): string {
  return points
    .map((point, index) => {
      const corner = corners[index];
      if (!corner) return `L${at(point)}`;
      const { from, to } = corner;
      return `L${at(from)}C${at(towards(from, point, SQUARE))} ${at(towards(to, point, SQUARE))} ${at(to)}`;
    })
    .join("");
}

/**
 * A stroke along `line`, whose segments go straight up, down or across. `round`
 * holds one entry for each corner, or one for all of them.
 */
function stroke(
  line: readonly Point[],
  pen: Pen,
  round: Round | readonly Round[],
  closed = false,
): string {
  const count = line.length;
  const step = (index: number): Point => {
    const [x0, y0] = line[(index + count) % count] ?? [0, 0];
    const [x1, y1] = line[(index + 1) % count] ?? [0, 0];
    return [Math.sign(x1 - x0), Math.sign(y1 - y0)];
  };
  const build = (hand: 1 | -1) => {
    const points: Point[] = [];
    const corners: (Corner | undefined)[] = [];
    let turns = 0;
    line.forEach(([x, y], index) => {
      const first = !closed && index === 0;
      const last = !closed && index === count - 1;
      const before = first ? step(0) : step(index - 1);
      const after = last ? before : step(index);
      // On the left of the way that the stroke goes, or on the right.
      const shift = ([dx, dy]: Point): Point => [
        (-dy * hand * pen.up) / 2,
        (dx * hand * pen.across) / 2,
      ];
      const [ax, ay] = shift(before);
      const [bx, by] = shift(after);
      const point: Point = first || last ? [x + ax, y + ay] : [x + ax + bx, y + ay + by];
      points.push(point);
      if (first || last) return corners.push(undefined);
      const own = "x" in round ? round : (round[turns++] ?? { x: 0, y: 0 });
      const turn = before[0] * after[1] - before[1] * after[0];
      const outside = turn * hand < 0;
      if (own.flush && outside) return corners.push(undefined);
      const half = outside ? 0.5 : -0.5;
      const rx = own.flush ? 0.4 * pen.up : Math.max(4, own.x + half * pen.up);
      const ry = own.flush ? 0.4 * pen.across : Math.max(4, own.y + half * pen.across);
      return corners.push({
        point,
        from: [point[0] - before[0] * rx, point[1] - before[1] * ry],
        to: [point[0] + after[0] * rx, point[1] + after[1] * ry],
      });
    });
    return { points, corners };
  };
  const left = build(1);
  const right = build(-1);
  // Each side starts with an L: the pen has to be put down first.
  const forth = `M${side(left.points, left.corners).slice(1)}`;
  const back = side(right.points.toReversed(), right.corners.toReversed().map(flip));
  return closed ? `${forth}ZM${back.slice(1)}Z` : `${forth}${back}Z`;
}

const box = (x0: number, y0: number, x1: number, y1: number) =>
  `M${at([x0, y1])}L${at([x1, y1])}L${at([x1, y0])}L${at([x0, y0])}Z`;
const shape = (...points: Point[]) => `M${points.map(at).join("L")}Z`;

/** Share of the slot that one upright stroke may take, so that the white inside survives. */
const DENSITY: Record<string, number> = {
  m: 0.235,
  w: 0.235,
  i: 0.42,
  j: 0.42,
  l: 0.42,
  t: 0.4,
  f: 0.4,
  r: 0.42,
  v: 0.28,
};

/** The outline of a character. Those without a drawing here come back empty. */
export function draw(character: string, width: number, weight: number, x = 0): string {
  const [letter = "", mark] = character.normalize("NFD");
  // A capital is the small letter drawn taller, when it has no shape of its own.
  const own = letter === "L" || letter === "P";
  const base = own ? letter : letter.toLowerCase();
  const height = letter === base && letter !== "7" && !own ? X_HEIGHT : CAPITAL;
  const up = Math.min(weight, (DENSITY[base] ?? 0.345) * (width - 2 * SIDE));
  const across = up * (1 - 0.14 * Math.min(1, up / 130));
  const pen = { up, across };
  const [x0, x1] = [x + SIDE, x + width - SIDE];
  const [left, right, middle] = [x0 + up / 2, x1 - up / 2, x + width / 2];
  const [top, bottom] = [height - across / 2, across / 2];
  const wide = right - left;
  const round: Round = { x: Math.min(210, wide * 0.5), y: Math.min(190, (top - bottom) * 0.42) };
  const flush: Round = { x: 0, y: 0, flush: true };

  const stem = (center: number, y0: number, y1: number) =>
    box(center - up / 2, y0, center + up / 2, y1);
  const beam = (y: number, from: number, to: number) =>
    box(from, y - across / 2, to, y + across / 2);
  /** The closed part of a letter, with the radius of its corners on each side. */
  const bowl = (onLeft: Round, onRight: Round) =>
    stroke(
      [
        [left, bottom],
        [left, top],
        [right, top],
        [right, bottom],
      ],
      pen,
      [onLeft, onLeft, onRight, onRight],
      true,
    );
  const waist = bottom + (top - bottom) * 0.53;
  const belly: Round = { x: Math.min(150, wide * 0.42), y: (waist - bottom) / 2 };
  const eye: Round = { x: Math.min(170, wide * 0.42), y: 0.24 * height };
  /** The corners of an m and of a w: two equal arches in the width of one. */
  const half: Round = { x: wide * 0.26, y: round.y };
  /** From one stem to the next, as in an n. */
  const arch = (from: number, to: number, corner: Round) =>
    stroke(
      [
        [from, 0],
        [from, top],
        [to, top],
        [to, 0],
      ],
      pen,
      [flush, corner],
    );
  /** An arch turned over, as in a u. */
  const cup = (from: number, to: number, corner: Round) =>
    stroke(
      [
        [from, height],
        [from, bottom],
        [to, bottom],
        [to, height],
      ],
      pen,
      [corner, flush],
    );

  /** Half a right angle: down to the right for a grave accent, to the left for an acute one. */
  const accent = (hand: number) => {
    const rise = 105;
    const thick = across * (1 - 0.3 * Math.min(1, up / 130)) * Math.SQRT2;
    const [inner, outer] = [(rise - thick) / 2, (rise + thick) / 2];
    const [low, high] = [X_HEIGHT + 62, X_HEIGHT + 62 + rise];
    return shape(
      [middle - hand * outer, high],
      [middle - hand * inner, high],
      [middle + hand * outer, low],
      [middle + hand * inner, low],
    );
  };
  /** A point keeps its size, close to the word that it ends. */
  const point = Math.max(up, 34) * 1.1;
  const near = Math.min(middle - point / 2, x0 + 60);
  const dot = (low: number, tail = 0) =>
    shape(
      [near, low + point],
      [near + point, low + point],
      [near + point, low],
      [near + point - 0.6 * tail, low - tail],
      [near, low - tail],
    );
  /**
   * Width, along the line of writing, of a stroke that goes from corner to corner
   * of a box. The wider it is, the steeper it runs: a few steps settle both.
   */
  const slant = (run: number, rise: number) => {
    let thick = up;
    for (let step = 0; step < 12; step++) {
      thick = (0.92 * up * Math.hypot(run - thick, rise)) / rise;
    }
    return thick;
  };
  /** The stroke of a z, between two heights. */
  const slash = (low: number, high: number) => {
    const thick = slant(x1 - x0, high - low);
    return shape([x1 - thick, high], [x1, high], [x0 + thick, low], [x0, low]);
  };
  /** The point of an i or a j. */
  const over = (center: number) => {
    const reach = Math.max(up, 34) / 2;
    return mark
      ? ""
      : box(center - reach, X_HEIGHT + 66, center + reach, X_HEIGHT + 66 + 1.9 * reach);
  };
  /** What hangs below a g, a j or a y. */
  const tail = (from: number, high: number) =>
    stroke(
      [
        [from, high],
        [from, DESCENDER + across / 2],
        [x0 + 10, DESCENDER + across / 2],
      ],
      pen,
      { x: Math.min(round.x, 0.6 * (from - x0)), y: Math.min(130, round.y) },
    );

  const paths: Record<string, () => string> = {
    a: () =>
      stroke(
        [
          [x0 + 4, top],
          [right, top],
          [right, 0],
        ],
        pen,
        round,
      ) +
      stroke(
        [
          [left, bottom],
          [left, waist],
          [right, waist],
          [right, bottom],
        ],
        pen,
        [belly, belly, flush, flush],
        true,
      ),
    b: () => stem(left, 0, ASCENDER) + bowl(flush, round),
    c: () =>
      stroke(
        [
          [x1, top],
          [left, top],
          [left, bottom],
          [x1, bottom],
        ],
        pen,
        round,
      ),
    d: () => stem(right, 0, ASCENDER) + bowl(round, flush),
    e: () =>
      stroke(
        [
          [right, waist - across / 2],
          [right, top],
          [left, top],
          [left, bottom],
          [x1, bottom],
        ],
        pen,
        round,
      ) + beam(waist, left, right),
    f: () => {
      const center = x0 + Math.max(0.16 * wide, up / 2) + up / 2;
      const high = ASCENDER - across / 2;
      const bend = { x: Math.min(170, (x1 - center) * 0.6), y: 130 };
      return (
        stroke(
          [
            [center, 0],
            [center, high],
            [x1, high],
          ],
          pen,
          bend,
        ) + beam(top, x0, x1)
      );
    },
    g: () => bowl(round, flush) + tail(right, X_HEIGHT),
    h: () => stem(left, 0, ASCENDER) + arch(left, right, round),
    i: () =>
      stroke(
        [
          [x0 + 10, top],
          [middle, top],
          [middle, 0],
        ],
        pen,
        flush,
      ) +
      beam(bottom, x0, x1) +
      over(middle),
    j: () => {
      const center = middle + 0.3 * wide;
      return beam(top, x0 + 0.24 * wide, center) + tail(center, X_HEIGHT) + over(center);
    },
    k: () => {
      // Arm and leg meet on the stem, a little below the middle.
      const [from, meet] = [left + up / 2, 0.47 * height];
      const thick = Math.min(slant(x1 - from, height - meet), 0.8 * (x1 - from));
      const rise = (height - meet) / (x1 - from - thick / 2);
      const [above, below] = [meet + (rise * thick) / 2, meet - (rise * thick) / 2];
      const fall = below / (x1 - from - thick);
      const crotch = (fall * thick) / (rise + fall);
      return (
        stem(left, 0, ASCENDER) +
        shape(
          [from - 1, above],
          [x1 - thick, height],
          [x1, height],
          [from + crotch, below + rise * crotch],
          [x1, 0],
          [x1 - thick, 0],
          [from - 1, below],
        )
      );
    },
    l: () =>
      stroke(
        [
          [x0 + 10, ASCENDER - across / 2],
          [middle, ASCENDER - across / 2],
          [middle, 0],
        ],
        pen,
        flush,
      ) + beam(bottom, x0, x1),
    L: () =>
      stroke(
        [
          [left, height],
          [left, bottom],
          [x1, bottom],
        ],
        pen,
        flush,
      ),
    // Light, it is two n's. Heavier, the bar closes the notch that would be left between them.
    m: () =>
      arch(left, middle, half) +
      arch(middle, right, half) +
      (up > 50 ? beam(top, left, middle) : ""),
    n: () => arch(left, right, round),
    o: () => bowl(round, round),
    p: () => stem(left, DESCENDER, X_HEIGHT) + bowl(flush, round),
    P: () =>
      stem(left, 0, height) +
      stroke(
        [
          [left, 0.4 * height],
          [left, top],
          [right, top],
          [right, 0.4 * height],
        ],
        pen,
        [flush, flush, eye, eye],
        true,
      ),
    q: () => stem(right, DESCENDER, X_HEIGHT) + bowl(round, flush),
    r: () =>
      stroke(
        [
          [left, 0],
          [left, top],
          [right, top],
          [right, X_HEIGHT - across - 70],
        ],
        pen,
        // Never longer than the end that hangs from it.
        [flush, { x: round.x, y: Math.min(90, 60 + across / 2) }],
      ),
    s: () => {
      const swing = (top - bottom) / 2;
      const center = bottom + swing;
      return stroke(
        [
          [x1 - 6, top],
          [left, top],
          [left, center],
          [right, center],
          [right, bottom],
          [x0 + 6, bottom],
        ],
        pen,
        { x: Math.min(170, wide * 0.42), y: swing / 2 },
      );
    },
    t: () => {
      const center = x0 + Math.max(0.16 * wide, up / 2) + up / 2;
      const bend = { x: Math.min(170, (x1 - center) * 0.6), y: 130 };
      return (
        stroke(
          [
            [center, 715],
            [center, bottom],
            [x1, bottom],
          ],
          pen,
          bend,
        ) + beam(top, x0, x1)
      );
    },
    u: () => cup(left, right, round),
    v: () => {
      const run = middle - x0;
      const thick = (up * Math.hypot(run, height)) / height;
      const foot = 0.75 * up;
      return shape(
        [x0, height],
        [x0 + thick, height],
        [middle, (height * (foot * 0.5 + thick * 0.3)) / run],
        [x1 - thick, height],
        [x1, height],
        [middle + foot / 2, 0],
        [middle - foot / 2, 0],
      );
    },
    w: () =>
      cup(left, middle, half) +
      cup(middle, right, half) +
      (up > 50 ? beam(bottom, middle, right) : ""),
    x: () => {
      const thick = slant(x1 - x0, height);
      return slash(0, height) + shape([x0, height], [x0 + thick, height], [x1, 0], [x1 - thick, 0]);
    },
    y: () => cup(left, right, round) + tail(right, height),
    z: () => beam(top, x0, x1) + beam(bottom, x0, x1) + slash(across - 1, X_HEIGHT - across + 1),
    "7": () => beam(top, x0, x1) + slash(0, height - across + 1),
    ".": () => dot(0),
    ",": () => dot(0, 0.9 * point),
    ":": () => dot(0) + dot(X_HEIGHT - point),
    "'": () => box(near, ASCENDER - 220, near + 0.9 * point, ASCENDER),
    "?": () =>
      box(middle - point / 2, 0, middle + point / 2, point) +
      stroke(
        [
          [x0, top],
          [right, top],
          [right, 0.5 * height],
          [middle, 0.5 * height],
          [middle, 0.29 * height],
        ],
        pen,
        [round, { x: Math.min(90, 0.25 * wide), y: 70 }, flush],
      ),
  };
  // In the decomposed form an acute accent is U+0301.
  return (paths[base]?.() ?? "") + (mark ? accent(mark === "\u0301" ? -1 : 1) : "");
}
