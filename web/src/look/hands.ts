/** Two hands on a keyboard: where everything stands. `Hands.svelte` draws it. */
import { type Chord, chordsFor, describe, type Finger, placeOf, REST } from "../learn/layouts";
import type { KeyValue, Layout } from "../learn/types";
import { LEAN, type Point } from "./stairs";

/** The words written on the wide keys. `altGr` is Option on a Mac. */
export type Words = Readonly<
  Record<"space" | "shift" | "altGr" | "enter" | "backspace" | "tab", string>
>;

/** From a key to the next one, and the row where the hands rest. */
const U = 68;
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
function covers(curve: Curve, [x, y]: Point): boolean {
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

/** Where each finger leaves the drawing, and where it rests. */
const FINGERS: readonly (readonly [foot: number, tip: Point])[] = [
  [-334, at(0, HOME)],
  [-278, at(1, HOME)],
  [-222, at(2, HOME)],
  [-166, at(3, HOME)],
  [-112, [-74, 156]],
  [36, [-7, 156]],
  [86, at(6, HOME)],
  [142, at(7, HOME)],
  [198, at(8, HOME)],
  [254, at(9, HOME)],
];
const isThumb = (finger: number) => finger === 4 || finger === 5;

const thumbOf = (foot: number, [x, y]: Point): Curve => [
  [foot, 340],
  [foot + (x - foot) * 0.14, 262],
  [x + (foot - x) * 0.48, y + 50],
  [x, y],
];
/** The fingers of a hand that rests. */
const RESTING: readonly Curve[] = FINGERS.map(([foot, [x, y]], finger) =>
  isThumb(finger)
    ? thumbOf(foot, [x, y])
    : [
        [foot, FOOT + 100],
        [foot, 196],
        [x + (foot - x) * 0.3, y + 150],
        [x, y],
      ],
);
export const restOf = (finger: Finger): Curve => RESTING[finger] ?? thumbOf(0, [0, 0]);
const tipOf = (finger: Finger): Point => restOf(finger)[3];
const knuckleOf = (finger: Finger) => across(restOf(finger), PARTING);

/** It leaves for another key, but its knuckle stays where it is. */
export function reach(finger: Finger, [x, y]: Point): Curve {
  if (isThumb(finger)) return thumbOf(restOf(finger)[0][0], [x, y]);
  const [knuckle, base] = [knuckleOf(finger), PARTING + 14];
  // One bend, at half its length: a finger has no bones for two.
  const bend: Point = [knuckle + (x - knuckle) * 0.36, (base + y) / 2];
  return [
    [knuckle, base],
    [knuckle + ((bend[0] - knuckle) * 2) / 3, base + ((bend[1] - base) * 2) / 3],
    [x + ((bend[0] - x) * 2) / 3, y + ((bend[1] - y) * 2) / 3],
    [x, y],
  ];
}

/** The palm goes up to where the fingers part, and between them it has a round edge. */
const WEBS = ["C-162 296-146 312-116 318", "C84 296 66 312 40 318"] as const;
const sideOf = (side: 0 | 1) => {
  const fingers = side === 0 ? ([0, 1, 2, 3] as const) : ([6, 7, 8, 9] as const);
  const thumb: Finger = side === 0 ? 4 : 5;
  const places = fingers.map(knuckleOf);
  const [outer, inner] = side === 0 ? [places[0], places[3]] : [places[3], places[0]];
  return {
    fingers,
    thumb,
    palm: `M${outer} 360V${PARTING}H${inner}V266${WEBS[side]}V360z`,
    partings: places.slice(1).map((place, index) => {
      const before = places[index] ?? 0;
      return { x: (before + place) / 2, r: (place - before - THICK) / 2 };
    }),
  };
};
export const SIDES = [sideOf(0), sideOf(1)] as const;

/** A wide key: a flat shape that leans like its columns. */
export interface Cap {
  readonly code: string;
  readonly word: keyof Words;
  readonly path: string;
  /** Where its finger goes, and where its word stands beside the finger. */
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
  readonly curve: Curve;
  readonly thumb: boolean;
  /** How far its hand has moved. */
  readonly pose: Point;
  readonly ridge: boolean;
  /** What the key gives, alone and with Shift: only one of them is in sight. */
  readonly labels: readonly { readonly id: string; readonly text: string }[];
}

export interface Drawing {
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
    readonly side: 0 | 1;
    readonly pose: Point;
    /** The thumb that rests: it stays on the space bar when its hand goes up. */
    readonly thumb: Curve;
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
  readonly code: string;
  readonly place: Point;
}

/** How far a hand moves for what its fingers have to reach. */
function poseOf(targets: readonly Target[]): Point {
  let [x, y] = [0, 0];
  const thumb = targets.some(({ code }) => code === "AltRight");
  for (const { finger, place } of targets) {
    if (isThumb(finger)) continue;
    const [dx, dy] = minus(place, tipOf(finger));
    // Never towards the other hand: the thumbs are there.
    x = dx < 0 === finger < 5 ? beyond(dx, 100, 1) : 0;
    y = beyond(dy, U + 6, 0.6);
    // AltGr is far from the thumb: the hand goes there, as much as the finger that strikes allows.
    if (thumb) x = Math.max(x, Math.min(Math.max(15, dx), 70));
  }
  if (thumb && targets.length === 1) x = 70;
  // The same pose for reaches that are almost the same.
  return [Math.round(x / 15) * 15, Math.round(y / 15) * 15];
}

/** Everything that these characters may need, drawn beforehand. */
export function drawingOf(layout: Layout, characters: Iterable<string>): Drawing {
  const { keys, shape } = layout;
  const chords = new Map<string, Chord>();
  const add = (chord: Chord) => chords.set(keyOf(chord), chord);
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
    const targets: Target[] = [];
    if (chord) {
      const { finger, hold } = describe(chord, shape);
      targets.push({ finger, code: chord.code, place: middleOf(chord.code) });
      for (const held of hold) {
        const code =
          held.key === "altGr" ? "AltRight" : held.finger < 5 ? "ShiftLeft" : "ShiftRight";
        targets.push({ finger: held.finger, code, place: middleOf(code) });
      }
    }
    for (const side of [0, 1] as const) {
      const own = targets.filter(({ finger }) => finger < 5 === (side === 0));
      const pose = poseOf(own);
      const id = `${side}@${write(pose)}`;
      const { thumb } = SIDES[side];
      const [x, y] = tipOf(thumb);
      hands.set(id, { id, side, pose, thumb: reach(thumb, [x, y - pose[1]]) });
      shown.add(id);
      for (const { finger, code, place } of own) {
        const curve = reach(finger, minus(place, pose));
        const strikes = code === chord?.code && keys[code] !== undefined;
        const levels = strikes ? (chord.altGr ? [2, 3] : [0, 1]) : [];
        const way = `${code}@${write(pose)}${strikes && chord.altGr ? "+" : ""}`;
        striking.set(way, {
          id: way,
          curve,
          thumb: isThumb(finger),
          pose,
          ridge: RIDGES.has(code),
          labels: levels.map((level) => ({ id: `${way}:${level % 2}`, text: value(code, level) })),
        });
        shown.add(way).add(`!${finger}`).add(code);
        if (strikes) shown.add(`${way}:${chord.shift ? 1 : 0}`).add(`-${code}`);
        // The thumb gets to AltGr below the letters.
        if (finger === 5) continue;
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
    top: (Math.min(...rows) - HOME) * U - 34,
    caps,
    needed,
    letters,
    hands: [...hands.values()],
    striking: [...striking.values()],
    scenes,
  };
}
