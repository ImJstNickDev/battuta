/** Two hands on a keyboard: where everything stands. `Hands.svelte` draws it. */
import {
  type Chord,
  chordsFor,
  describe,
  type Finger,
  type Grip,
  gripOn,
  isThumb,
  placeOf,
  pressesOf,
  REST,
} from "../learn/layouts";
import type { KeyValue, Layout } from "../learn/types";
import { LEAN, type Point } from "./stairs";

/** The words written on the wide keys. `altGr` is Option on a Mac. */
export type Words = Readonly<
  Record<"space" | "shift" | "altGr" | "enter" | "backspace" | "tab", string>
>;

/** From a key to the next one, and the row where the hands rest. */
export const U = 68;
const HOME = 2;
const at = (lane: number, row: number): Point => [
  (lane - 5.5 + (row - HOME) * LEAN) * U,
  (row - HOME) * U,
];
const minus = ([ax, ay]: Point, [bx, by]: Point): Point => [ax - bx, ay - by];

export const write = (point: Point) => point.map(Math.round).join(" ");

/** The wrists leave the drawing here. */
export const FOOT = 250;
export const THICK = 54;
/** Where the fingers of a hand part. */
export const PARTING = 178;

/** A line that goes up, from the wrist to the middle of a key. */
export type Curve = readonly [Point, Point, Point, Point];
export const draw = ([from, ...rest]: Curve) => `M${write(from)}C${rest.map(write).join(" ")}`;

const cubic = (a: number, b: number, c: number, d: number, t: number) =>
  a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
/** How far a curve that goes up is from the left, at some height. */
export function across([a, b, c, d]: Curve, y: number): number {
  let [low, high] = [0, 1];
  for (let step = 0; step < 16; step++) {
    const middle = (low + high) / 2;
    if (cubic(a[1], b[1], c[1], d[1], middle) > y) low = middle;
    else high = middle;
  }
  return cubic(a[0], b[0], c[0], d[0], low);
}

/** Whether the middle of a letter is so near to a finger that its edge would cut it. */
export function covers(curve: Curve, [x, y]: Point): boolean {
  const [a, b, c, d] = curve;
  for (let t = 0; t <= 1; t += 1 / 32) {
    const [px, py] = [cubic(a[0], b[0], c[0], d[0], t), cubic(a[1], b[1], c[1], d[1], t)];
    if (Math.hypot(px - x, py - y) < THICK / 2 + 12) return true;
  }
  return false;
}

/** Its nail turns with the finger. */
export const turn = ([, , [bx, by], [x, y]]: Curve) =>
  Math.round((Math.atan2(x - bx, by - y) * 180) / Math.PI);

/** The height where the space bar is struck. */
const BAR = 156;
/** Where each finger of two hands leaves the drawing, and where it rests. */
const FEET = [-334, -278, -222, -166, -112, 36, 86, 142, 198, 254] as const;
const TIPS: readonly Point[] = [
  ...[0, 1, 2, 3].map((lane) => at(lane, HOME)),
  [-74, BAR],
  [-7, BAR],
  ...[6, 7, 8, 9].map((lane) => at(lane, HOME)),
];
/** How far a hand moves to rest in the middle, when it is alone, and where its thumb goes. */
const ALONE = { left: { by: 180, thumb: 75 }, right: { by: -204, thumb: -200 } } as const;

const thumbOf = (foot: number, [x, y]: Point): Curve => [
  [foot, 340],
  [foot + (x - foot) * 0.14, 262],
  [x + (foot - x) * 0.48, y + 50],
  [x, y],
];
const fingerAt = (foot: number, [x, y]: Point): Curve => [
  [foot, FOOT + 100],
  [foot, 196],
  [x + (foot - x) * 0.3, y + 150],
  [x, y],
];
export const tipOf = (rest: Curve): Point => rest[3];
export const knuckleOf = (rest: Curve) => across(rest, PARTING);

/** It leaves for another key, but its knuckle stays where it is. */
export function reach(finger: Finger, rest: Curve, [x, y]: Point): Curve {
  if (isThumb(finger)) return thumbOf(rest[0][0], [x, y]);
  const [knuckle, base] = [knuckleOf(rest), PARTING + 14];
  // One bend, at half its length: a finger has no bones for two.
  const bend: Point = [knuckle + (x - knuckle) * 0.36, (base + y) / 2];
  return [
    [knuckle, base],
    [knuckle + ((bend[0] - knuckle) * 2) / 3, base + ((bend[1] - base) * 2) / 3],
    [x + ((bend[0] - x) * 2) / 3, y + ((bend[1] - y) * 2) / 3],
    [x, y],
  ];
}

/** A hand that rests, with the fingers that somebody uses. */
export interface Side {
  readonly side: 0 | 1;
  readonly fingers: ReadonlyMap<Finger, Curve>;
  readonly thumb: Finger | undefined;
  readonly palm: string;
}

/** Between the thumb and the palm there is a round edge too. */
const webOf = (side: 0 | 1, by: number) =>
  side === 0
    ? `C${by - 162} 296 ${by - 146} 312 ${by - 116} 318`
    : `C${by + 84} 296 ${by + 66} 312 ${by + 40} 318`;

function sideOf(side: 0 | 1, { fingers: used, alone }: Pick<Grip, "fingers" | "alone">): Side {
  const middle = alone && ALONE[alone];
  const by = middle?.by ?? 0;
  const curveOf = (finger: Finger): Curve => {
    const foot = FEET[finger] + by;
    const [x, y] = tipAtHome(finger);
    if (isThumb(finger)) return thumbOf(foot, [middle?.thumb ?? x, y]);
    return fingerAt(foot, [middle ? x + (side === 0 ? 3 : -3) * U : x, y]);
  };
  const own = used.filter((finger) => finger < 5 === (side === 0));
  const thumb = own.find(isThumb);
  // From the little finger to the index.
  const all = side === 0 ? ([0, 1, 2, 3] as const) : ([9, 8, 7, 6] as const);
  const [outer, , , inner] = all.map((finger) => knuckleOf(curveOf(finger)));
  const places = all.flatMap((one) => (own.includes(one) ? knuckleOf(curveOf(one)) : []));
  const [start, end] = [places[0] ?? outer, places.at(-1) ?? inner];
  // Two fingers part with a round edge.
  const partings = places.slice(1).map((place, index) => {
    const before = places[index] ?? place;
    const half = (Math.abs(place - before) - THICK) / 2;
    const way = Math.sign(place - before);
    const [from, to] = [before + (way * THICK) / 2, place - (way * THICK) / 2];
    return `H${from}A${half} ${Math.min(half, 12)} 0 0 ${way > 0 ? 0 : 1} ${to} ${PARTING}`;
  });
  return {
    side,
    fingers: new Map(own.map((finger) => [finger, curveOf(finger)])),
    thumb,
    // As wide as with all the fingers, and round where the outer ones are not there.
    palm: [
      `M${outer} 360`,
      start === outer ? `V${PARTING}` : `V262Q${outer} 196 ${start} ${PARTING}`,
      ...partings,
      end === inner ? `H${inner}V266` : `H${end}Q${inner} 196 ${inner} 266`,
      thumb === undefined ? "" : webOf(side, by),
      "V360z",
    ].join(""),
  };
}

/** The hands of whoever has this grip: one, or both. */
export const sidesOf = (grip: Grip): readonly Side[] =>
  ([0, 1] as const)
    .filter((side) => !grip.alone || (grip.alone === "left") === (side === 0))
    .map((side) => sideOf(side, grip));

/** The hands that have these fingers, each at its own side even when it is alone. */
export const handsAtHome = (fingers: readonly Finger[]): readonly Side[] =>
  ([0, 1] as const)
    .filter((side) => fingers.some((finger) => finger < 5 === (side === 0)))
    .map((side) => sideOf(side, { fingers, alone: undefined }));

/** Where a finger of two hands rests. */
export const tipAtHome = (finger: Finger): Point => TIPS[finger] ?? [0, 0];

/** A wide key: a flat shape that leans like its columns. */
export interface Cap {
  readonly code: string;
  readonly word: keyof Words;
  readonly path: string;
  /** Where a finger goes, and where its word stands beside the finger. */
  readonly press: Point;
  readonly label: Point;
}

function cap(
  code: string,
  word: keyof Words,
  row: number,
  [from, to]: readonly [number, number],
  press: number,
  label: number,
  rows = 1,
): Cap {
  const [x, y] = at((from + to) / 2, row - (rows - 1) / 2);
  const [width, height] = [(to - from) * U - 8, rows * U - 8];
  const left = Math.round(x - (width + LEAN * height) / 2);
  return {
    code,
    word,
    path: `M${left} ${y - height / 2}h${width}l${LEAN * height} ${height}h${-width}z`,
    // In the lowest row the word stands above the thumb, elsewhere beside the finger.
    press: row === 4 ? [at(press, row)[0], y + 20] : at(press, row),
    label: row === 4 ? [at(label, row)[0], y - 19] : at(label, row - rows + 1),
  };
}

const capsOf = (iso: boolean): readonly Cap[] => [
  cap("Space", "space", 4, [1.2, 6.1], 4.57, 4.07),
  cap("AltRight", "altGr", 4, [6.2, 7.6], 6.7, 6.8),
  iso
    ? cap("ShiftLeft", "shift", 3, [-3.3, -1.5], -1.75, -2.7)
    : cap("ShiftLeft", "shift", 3, [-2.8, -0.5], -1.1, -2.1),
  cap("ShiftRight", "shift", 3, [9.5, 12.3], 10.2, 11.4),
  iso
    ? cap("Enter", "enter", 2, [11.5, 12.9], 12.15, 12.2, 2)
    : cap("Enter", "enter", 2, [10.5, 12.8], 11.1, 12.1),
  cap("Backspace", "backspace", 0, [11.5, 13.7], 11.8, 12.9),
  cap("Tab", "tab", 1, [-2.1, -0.5], -1, -1.7),
];

/** Both halves of a word on a wide key, from its middle. */
const WORD = [-22, 22] as const;

/** What stands on a key: a mark that goes on the next letter has nothing to stand on by itself. */
export const written = (value: KeyValue | undefined): string => {
  const text = typeof value === "string" ? value : (value?.dead ?? "");
  return /^\p{M}/u.test(text) ? `\u25CC${text}` : text;
};

/** A finger on its way to a key, in full colour. */
export interface Striking {
  readonly id: string;
  readonly finger: Finger;
  readonly curve: Curve;
  /** How far its hand has moved. */
  readonly pose: Point;
  readonly ridge: boolean;
  /** What the key gives, alone and with Shift: only one of them is in sight. */
  readonly labels: readonly { readonly id: string; readonly text: string }[];
}

export interface Drawing {
  /** The hands with the fingers that are used: one, or both. */
  readonly sides: readonly Side[];
  /** The upper edge: rows that nobody needs yet have no room. */
  readonly top: number;
  readonly caps: readonly Cap[];
  /** Codes of the keys that something known asks for. The other caps come only when they are struck. */
  readonly needed: ReadonlySet<string>;
  readonly letters: readonly {
    readonly code: string;
    readonly text: string;
    readonly place: Point;
    readonly ridge: boolean;
  }[];
  readonly hands: readonly {
    readonly id: string;
    readonly side: Side;
    readonly pose: Point;
    /** The thumb that rests: it stays on the space bar when its hand goes up. */
    readonly thumb: Curve | undefined;
  }[];
  readonly striking: readonly Striking[];
  /**
   * What is in sight for each press, by `keyOf`. Beside the ids above there are the codes of the
   * wide keys to strike, `!3` for a finger that has left its place, `-KeyO` for a letter or a word
   * that would lie under a finger and look like one more to press.
   */
  readonly scenes: ReadonlyMap<string, ReadonlySet<string>>;
}

export const keyOf = ({ code, shift, altGr }: Chord) =>
  `${shift ? "^" : ""}${altGr ? "+" : ""}${code}`;
/** The scene of two hands that rest. */
export const IDLE = "";

/** The two keys that can be felt without looking. */
const RIDGES = new Set(["KeyF", "KeyJ"]);

/** What a finger cannot do alone, the hand does. */
const beyond = (distance: number, alone: number, share: number) =>
  Math.sign(distance) * Math.max(0, Math.abs(distance) - alone) * share;

interface Target {
  readonly finger: Finger;
  /** Where the finger rests. */
  readonly rest: Curve;
  readonly code: string;
  readonly place: Point;
}

/** How far a hand moves for what its fingers have to reach. */
function poseOf(targets: readonly Target[], alone: boolean): Point {
  let [x, y] = [0, 0];
  // AltGr is far from the thumb: the hand goes there, as much as the finger that strikes allows.
  const thumb = targets.find(({ finger, code }) => isThumb(finger) && code === "AltRight");
  // Another finger that holds it is bent already: the hand cannot go up, or it would hide it.
  const bent = !thumb && targets.length > 1;
  for (const { finger, rest, code, place } of targets) {
    if (isThumb(finger)) continue;
    const [dx, dy] = minus(place, tipOf(rest));
    if (code === "AltRight") {
      // Another finger strikes, and this one bends. Alone, it goes there with its hand.
      if (targets.length === 1) x = place[0] - knuckleOf(rest);
      continue;
    }
    // An index finger never goes towards the other hand: the thumbs are there.
    const outwards = dx < 0 === finger < 5;
    const free = alone || outwards || (finger !== 3 && finger !== 6);
    // On its way to the row below, a finger of a hand in the middle would lie over the thumb.
    x = free ? beyond(dx, alone && dy > 0 ? 35 : 100, 1) : 0;
    y = bent ? 0 : beyond(dy, U + 6, 0.6);
    if (thumb) x = Math.max(x, Math.min(Math.max(15, dx), 70));
  }
  if (thumb && targets.length === 1) x = thumb.place[0] - tipOf(thumb.rest)[0] - 75;
  // The same pose for reaches that are almost the same.
  return [Math.round(x / 15) * 15, Math.round(y / 15) * 15];
}

/** Where a finger presses the space bar: a thumb is on it already, another finger bends. */
const barFor = (finger: Finger, rest: Curve): Point =>
  isThumb(finger) ? tipOf(rest) : [Math.min(Math.max(knuckleOf(rest), -200), 70), BAR];

/** Everything that these characters may need, drawn beforehand. */
export function drawingOf(layout: Layout, characters: Iterable<string>): Drawing {
  const { keys, shape } = layout;
  const grip = gripOn(layout);
  const sides = sidesOf(grip);
  const chords = new Map<string, Chord>();
  const add = (chord: Chord) => {
    for (const press of pressesOf(layout, chord)) chords.set(keyOf(press), press);
  };
  const labels = new Map<string, string>();
  const needed = new Set(["Space"]);
  const value = (code: string, level: number) => written(keys[code]?.[level]);
  // The keys where the fingers rest are always in sight, and always have the same name.
  for (const code of REST) if (keys[code]) labels.set(code, value(code, 0));

  for (const character of characters)
    for (const chord of chordsFor(layout, character)) {
      const { code, shift, altGr } = chord;
      add(chord);
      // Whoever knows a letter meets its capital too.
      if (keys[code] && !altGr) add({ ...chord, shift: !shift });
      if (shift) needed.add("ShiftLeft").add("ShiftRight");
      if (altGr) needed.add("AltRight");
      needed.add(code);
      if (!keys[code]) continue;
      // A key is named by its plain character, or by the first that was met.
      const level = (altGr ? 2 : 0) + (shift ? 1 : 0);
      const before = labels.get(code);
      if (before === undefined || level === 0) labels.set(code, value(code, level));
    }

  const caps = capsOf(shape === "iso");
  const middleOf = (code: string): Point => {
    const wide = caps.find((one) => one.code === code);
    if (wide) return wide.press;
    const { lane, row } = placeOf(code, shape) ?? { lane: 5, row: 4 };
    return at(lane, row);
  };
  const letters = Array.from(labels, ([code, text]) => ({
    code,
    text,
    place: middleOf(code),
    ridge: RIDGES.has(code),
  }));

  const hands = new Map<string, Drawing["hands"][number]>();
  const striking = new Map<string, Striking>();
  const scene = (chord?: Chord): ReadonlySet<string> => {
    const shown = new Set<string>();
    const struck: { finger: Finger; code: string }[] = [];
    if (chord) {
      const { finger, hold } = describe(layout, chord);
      struck.push({ finger, code: chord.code });
      for (const held of hold) {
        const code =
          held.key === "altGr" ? "AltRight" : held.finger < 5 ? "ShiftLeft" : "ShiftRight";
        struck.push({ finger: held.finger, code });
      }
    }
    for (const side of sides) {
      const own = struck.flatMap(({ finger, code }): Target[] => {
        const rest = side.fingers.get(finger);
        if (!rest) return [];
        const place = code === "Space" ? barFor(finger, rest) : middleOf(code);
        return [{ finger, rest, code, place }];
      });
      const pose = poseOf(own, grip.alone !== undefined);
      const id = `${side.side}@${write(pose)}`;
      const { thumb } = side;
      const resting = thumb && side.fingers.get(thumb);
      if (resting) {
        const [x, y] = tipOf(resting);
        // Nor does it meet the other thumb.
        const inwards = !grip.alone && pose[0] > 0 === (side.side === 0) ? pose[0] : 0;
        hands.set(id, {
          id,
          side,
          pose,
          thumb: reach(thumb, resting, [x - inwards, y - pose[1]]),
        });
      } else hands.set(id, { id, side, pose, thumb: undefined });
      shown.add(id);
      for (const { finger, rest, code, place } of own) {
        const curve = reach(finger, rest, minus(place, pose));
        const strikes = code === chord?.code && keys[code] !== undefined;
        const levels = strikes ? (chord.altGr ? [2, 3] : [0, 1]) : [];
        const way = `${code}@${write(pose)}${strikes && chord.altGr ? "+" : ""}`;
        striking.set(way, {
          id: way,
          finger,
          curve,
          pose,
          ridge: RIDGES.has(code),
          labels: levels.map((level) => ({ id: `${way}:${level % 2}`, text: value(code, level) })),
        });
        shown.add(way).add(`!${finger}`).add(code);
        if (strikes) shown.add(`${way}:${chord.shift ? 1 : 0}`).add(`-${code}`);
        // The thumb gets to AltGr below the letters.
        if (isThumb(finger)) continue;
        for (const letter of letters)
          if (covers(curve, minus(letter.place, pose))) shown.add(`-${letter.code}`);
        for (const wide of caps)
          if (
            wide.code !== code &&
            WORD.some((end) => covers(curve, minus(wide.label, [pose[0] + end, pose[1]])))
          )
            shown.add(`-${wide.code}`);
      }
    }
    return shown;
  };
  const scenes = new Map([[IDLE, scene()]]);
  for (const [key, chord] of chords) scenes.set(key, scene(chord));

  const rows = [HOME, ...Array.from(needed, (code) => placeOf(code, shape)?.row ?? HOME)];
  return {
    sides,
    top: (Math.min(...rows) - HOME) * U - 34,
    caps,
    needed,
    letters,
    hands: [...hands.values()],
    striking: [...striking.values()],
    scenes,
  };
}
