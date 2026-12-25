/** What a keyboard can type, with which keys, and with which fingers. */
import type { Layout } from "./types";

/** From the left little finger, 0, to the right one, 9. The thumbs are 4 and 5. */
export type Finger = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** One press of the keyboard: a key, and what is held down with it. */
export interface Chord {
  /** `KeyboardEvent.code`. */
  readonly code: string;
  readonly shift: boolean;
  readonly altGr: boolean;
}

/** Where a key is. */
export interface Place {
  /** 0 has the digits, 2 is where the fingers rest, 4 has the space bar. */
  readonly row: number;
  /** The leaning column, counted from the one of `1 Q A Z`. */
  readonly lane: number;
}

/** The keys of each row, and the lane of the first. `Shift` starts further out on both sides. */
const ROWS: readonly (readonly [first: number, keys: string])[] = [
  [
    -1,
    "Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace",
  ],
  [-1, "Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight"],
  [0, "KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Backslash Enter"],
  [-2, "ShiftLeft IntlBackslash KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight"],
  // Each thumb has its half of the space bar, and AltGr is just beyond the right one.
  [5, "Space AltRight"],
];

const PLACES: ReadonlyMap<string, Place> = new Map(
  ROWS.flatMap(([first, keys], row) =>
    keys.split(" ").map((code, index) => [code, { row, lane: first + index }] as const),
  ),
);
/** The two keys that ANSI keyboards have elsewhere. */
const ANSI: Readonly<Record<string, Place>> = {
  Backslash: { row: 1, lane: 12 },
  Enter: { row: 2, lane: 11 },
};

/** Where a key is on a keyboard of that shape, or nothing if no finger is taught to reach it. */
export const placeOf = (code: string, shape: Layout["shape"]): Place | undefined =>
  (shape === "ansi" ? ANSI[code] : undefined) ?? PLACES.get(code);

/** The keys where the fingers rest, from the left little finger. The thumbs share the last one. */
export const REST: readonly string[] = [
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyF",
  "Space",
  "Space",
  "KeyJ",
  "KeyK",
  "KeyL",
  "Semicolon",
];

const FINGERS: readonly Finger[] = [0, 1, 2, 3, 3, 6, 6, 7, 8, 9];

/** An index finger has two lanes, a little finger everything outside. */
export function fingerOf(code: string): Finger {
  const place = PLACES.get(code);
  if (!place) return 9;
  if (place.row === 4) return 5;
  return place.lane < 0 ? 0 : (FINGERS[place.lane] ?? 9);
}

export const handOf = (finger: Finger): "left" | "right" => (finger < 5 ? "left" : "right");

/** The little finger of the hand that does not strike the key. */
const shiftFor = (finger: Finger): Finger => (finger < 5 ? 9 : 0);

/** How a press is made, as data: the pages say it in words. */
export interface Gesture {
  readonly code: string;
  readonly finger: Finger;
  readonly hand: "left" | "right";
  readonly row: number;
  /** Keys to the right of where the finger rests, or to its left when negative. */
  readonly across: number;
  /** Rows above where the finger rests, or below it when negative. */
  readonly up: number;
  /** The key where the finger rests. */
  readonly rest: string;
  /** What to hold down before, and with which finger. */
  readonly hold: readonly { readonly key: "shift" | "altGr"; readonly finger: Finger }[];
}

export function describe({ code, shift, altGr }: Chord, shape: Layout["shape"] = "iso"): Gesture {
  const finger = fingerOf(code);
  const rest = REST[finger] ?? "Space";
  const place = placeOf(code, shape) ?? { row: 4, lane: 5 };
  const from = placeOf(rest, shape) ?? place;
  return {
    code,
    finger,
    hand: handOf(finger),
    row: place.row,
    across: place.lane - from.lane,
    up: from.row - place.row,
    rest,
    hold: [
      ...(shift ? [{ key: "shift", finger: shiftFor(finger) } as const] : []),
      ...(altGr ? [{ key: "altGr", finger: 5 } as const] : []),
    ],
  };
}

/** Fewer presses first, then fewer keys to hold, then the shorter reach: two rows move the hand. */
function effortOf(chords: readonly Chord[], shape: Layout["shape"]): number {
  return chords.reduce((sum, chord) => {
    const { hold, across, up } = describe(chord, shape);
    return sum + 1000 + 100 * hold.length + Math.abs(across) + up * up;
  }, 0);
}

type Ways = ReadonlyMap<string, readonly Chord[]>;

const plain = (code: string): Chord => ({ code, shift: false, altGr: false });

/** The best way to every character of a keyboard. */
function waysOf({ keys, dead, shape }: Layout): Ways {
  const ways = new Map([
    [" ", [plain("Space")]],
    ["\n", [plain("Enter")]],
    ["\t", [plain("Tab")]],
    ["\b", [plain("Backspace")]],
  ]);
  const marks = new Map<string, Chord[]>();
  const offer = (to: Map<string, Chord[]>, character: string, chords: Chord[]) => {
    const best = to.get(character);
    if (!best || effortOf(chords, shape) < effortOf(best, shape)) to.set(character, chords);
  };
  for (const [code, values] of Object.entries(keys)) {
    values.forEach((value, level) => {
      if (value === null) return;
      const chord = { code, shift: level % 2 === 1, altGr: level > 1 };
      if (typeof value === "string") offer(ways, value, [chord]);
      else offer(marks, value.dead, [chord]);
    });
  }
  // The second press is one of the single ones: no keyboard here asks for three.
  const single = new Map(ways);
  for (const [mark, first] of marks)
    for (const [second, result] of Object.entries(dead[mark] ?? {})) {
      const then = single.get(second);
      if (then) offer(ways, result, [...first, ...then]);
    }
  return ways;
}

const known = new WeakMap<Layout, Ways>();

function waysOn(layout: Layout): Ways {
  let ways = known.get(layout);
  if (!ways) known.set(layout, (ways = waysOf(layout)));
  return ways;
}

/** The presses that give a character: two with a dead key, none if this keyboard cannot type it. */
export const chordsFor = (layout: Layout, character: string): readonly Chord[] =>
  waysOn(layout).get(character) ?? [];

/** Every character that a keyboard can type, Tab and Enter too. */
export const charactersOf = (layout: Layout): readonly string[] => [...waysOn(layout).keys()];

export function canType(layout: Layout, text: string): boolean {
  return Array.from(text).every((character) => chordsFor(layout, character).length > 0);
}

/** The keys that tell one keyboard from another. */
const TELLING =
  "Backquote Minus Equal BracketLeft BracketRight Semicolon Quote Backslash IntlBackslash Comma Period Slash KeyQ KeyW KeyY KeyA KeyZ KeyM".split(
    " ",
  );
/** An accent by itself, which is how browsers call a dead key. */
const ACCENT = /^(?:[\^`~]|[^\p{ASCII}\p{L}])$/u;

/** What is needed to offer a keyboard, and to recognise it, without loading it. */
export interface LayoutInfo extends Pick<Layout, "id" | "name" | "system" | "suggest"> {
  /** What its telling keys give by themselves. */
  readonly telling: Readonly<Record<string, string | null>>;
}

export const infoOf = ({ id, name, system, suggest, keys }: Layout): LayoutInfo => ({
  id,
  name,
  system,
  ...(suggest && { suggest }),
  telling: Object.fromEntries(
    TELLING.flatMap((code) => {
      const own = keys[code]?.[0];
      return own ? [[code, typeof own === "string" ? own : null]] : [];
    }),
  ),
});

/** What a browser says about each key without modifiers, where it says it. */
type Keys = { get(code: string): string | undefined };

function systemIn(platform: string): "windows" | "linux" | "mac" {
  if (/mac|iphone|ipad/iu.test(platform)) return "mac";
  return /win/iu.test(platform) ? "windows" : "linux";
}

/** Below this share of telling keys, it is another keyboard. */
const ALIKE = 0.75;

function likeness({ telling }: LayoutInfo, keys: Keys): number {
  const said = Object.entries(telling).filter(([code]) => keys.get(code) !== undefined);
  const same = said.filter(([code, own]) => {
    const key = keys.get(code) ?? "";
    return own === null ? ACCENT.test(key) : key === own;
  });
  return said.length > 0 ? same.length / said.length : 0;
}

/**
 * The keyboard that a browser seems to have, by its keys, or else by its languages. Among those
 * that are alike, the one of this system: the others differ only in what AltGr gives.
 */
export function layoutLike(
  layouts: readonly LayoutInfo[],
  platform: string,
  languages: readonly string[],
  keys?: Keys,
): string {
  const system = systemIn(platform);
  const near = (one: LayoutInfo) =>
    one.system === system ? 3 : one.system === "any" ? 2 : one.system === "mac" ? 0 : 1;
  const best = (weight: (one: LayoutInfo) => number) =>
    layouts
      .map((one) => ({ one, weight: weight(one) }))
      .filter((found) => found.weight > 0)
      .toSorted((a, b) => b.weight - a.weight || near(b.one) - near(a.one))[0]?.one.id;

  const seen =
    keys &&
    best((one) => {
      const alike = likeness(one, keys);
      return alike >= ALIKE ? alike : 0;
    });
  if (seen) return seen;
  for (const language of [...languages, "en"]) {
    // "en-GB" is nearer to "en-gb" than to "en".
    const named = best(({ suggest = [] }) =>
      Math.max(
        0,
        ...suggest
          .filter((one) => `${language}-`.toLowerCase().startsWith(`${one}-`))
          .map((one) => one.length),
      ),
    );
    if (named) return named;
  }
  return layouts[0]?.id ?? "";
}

const platformOf = ({ userAgentData, platform }: Hints) => userAgentData?.platform || platform;

/** The keyboard of this browser, if it says it, or a guess from its language and system. */
export async function guessLayout(layouts: readonly LayoutInfo[]): Promise<string> {
  const hints: Hints = navigator;
  const keys = await hints.keyboard?.getLayoutMap?.().catch(() => undefined);
  return layoutLike(layouts, platformOf(hints), hints.languages, keys);
}

/** The system of this browser. */
export const systemOf = () => systemIn(platformOf(navigator));

/** What only some browsers have. */
interface Hints {
  readonly platform: string;
  readonly languages: readonly string[];
  readonly userAgentData?: { readonly platform: string };
  readonly keyboard?: { getLayoutMap?(): Promise<Keys> };
}
