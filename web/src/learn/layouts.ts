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

export const FINGERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const satisfies readonly Finger[];
export const handOf = (finger: number): "left" | "right" => (finger < 5 ? "left" : "right");
export const isThumb = (finger: number): boolean => finger === 4 || finger === 5;

/** The fingers of each hand without its thumb. The first ones take over the keys of the others. */
const LEFT: readonly Finger[] = [3, 2, 1, 0];
const RIGHT: readonly Finger[] = [6, 7, 8, 9];

/** Who has the lanes from the first: an index finger has two, a little finger everything outside. */
const LANES: readonly Finger[] = [0, 1, 2, 3, 3, 6, 6, 7, 8, 9];
/** The keys where the fingers rest, from the left little finger. The thumbs share one. */
export const REST: readonly string[] =
  "KeyA KeyS KeyD KeyF Space Space KeyJ KeyK KeyL Semicolon".split(" ");
/** One hand alone rests here, and its outer fingers have everything beyond. */
const MIDDLE = "KeyF KeyG KeyH KeyJ".split(" ");

/** Who strikes what, for the fingers that somebody uses. */
export interface Grip {
  /** The fingers in use, from the left. A thumb is one of them only beside a finger of its hand. */
  readonly fingers: readonly Finger[];
  /** The hand that does everything, when the other has no fingers in use. */
  readonly alone: "left" | "right" | undefined;
  /** The key where each finger rests. */
  readonly rest: ReadonlyMap<Finger, string>;
  /** The finger of each lane of the four upper rows. */
  readonly at: (lane: number) => Finger;
}

function gripFor(out: readonly number[]): Grip {
  const [left, right] = [LEFT, RIGHT].map((hand) => hand.filter((finger) => !out.includes(finger)));
  const alone = right?.length === 0 ? "left" : left?.length === 0 ? "right" : undefined;
  const fingers = FINGERS.filter(
    (finger) => !out.includes(finger) && (!alone || handOf(finger) === alone),
  );
  const first = alone === "left" ? 0 : 6;
  const usual = (lane: number): number => {
    if (alone) return first + Math.min(Math.max(lane - 3, 0), 3);
    return lane < 0 ? 0 : (LANES[lane] ?? 9);
  };
  const home = (finger: Finger) =>
    (alone && !isThumb(finger) ? MIDDLE[finger - first] : REST[finger]) ?? "Space";
  return {
    fingers,
    alone,
    rest: new Map(fingers.map((finger) => [finger, home(finger)])),
    at(lane) {
      const finger = usual(lane);
      // Between two that are as near, the first is the one closer to the index.
      const near = (one: Finger) => Math.abs(one - finger);
      return (
        (handOf(finger) === "left" ? left : right)?.reduce((best, one) =>
          near(one) < near(best) ? one : best,
        ) ?? 6
      );
    },
  };
}

const TEN = gripFor([]);
const grips = new WeakMap<readonly number[], Grip>();

export function gripOn({ out }: Pick<Layout, "out">): Grip {
  if (!out?.length) return TEN;
  let grip = grips.get(out);
  if (!grip) grips.set(out, (grip = gripFor(out)));
  return grip;
}

/** Whose fingers rest on F and J, the keys with a ridge: where everybody begins. */
export function whoIsOnRidges(layout: Pick<Layout, "out">): "both" | "left" | "right" | "other" {
  const { rest } = gripOn(layout);
  const [f, j] = ["KeyF", "KeyJ"].map((key) => [...rest].find(([, home]) => home === key)?.[0]);
  if (f === undefined || j === undefined) return "other";
  return handOf(f) === handOf(j) ? handOf(f) : "both";
}

/** The space bar is for a thumb, or for an index finger. */
const SPACE: readonly Finger[] = [5, 4, 6, 3, 7, 2, 8, 1, 9, 0];
/** AltGr is below the right middle finger. The other thumb is not long enough. */
const ALT_GR: readonly Finger[] = [5, 7, 6, 8, 9, 4, 3, 2, 1, 0];

/** The hand of two that would strike a key: for one hand alone, a side of the keyboard. */
export const sideOf = (code: string): "left" | "right" =>
  handOf(TEN.at(PLACES.get(code)?.lane ?? 9));

/** The finger that strikes a key. */
export function fingerOf(layout: Pick<Layout, "out">, code: string): Finger {
  const { at, fingers } = gripOn(layout);
  const { row, lane } = PLACES.get(code) ?? { row: 0, lane: 9 };
  if (row < 4) return at(lane);
  const order = code === "AltRight" ? ALT_GR : SPACE;
  return order.find((finger) => fingers.includes(finger)) ?? 5;
}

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
  /** What to hold down meanwhile, and with which finger. */
  readonly hold: readonly { readonly key: Modifier; readonly finger: Finger }[];
  /** What nobody is left to hold down: it is pressed before, and the computer remembers it. */
  readonly before: readonly Modifier[];
}

export type Modifier = "shift" | "altGr";

export function describe(layout: Pick<Layout, "shape" | "out">, chord: Chord): Gesture {
  const { code, shift, altGr } = chord;
  const { shape } = layout;
  const { at, alone, fingers, rest: homes } = gripOn(layout);
  const finger = fingerOf(layout, code);
  // Whoever strikes the space bar was on it, or just above.
  const rest = code === "Space" ? code : (homes.get(finger) ?? "Space");
  const place = placeOf(code, shape) ?? { row: 4, lane: 5 };
  const from = placeOf(rest, shape) ?? place;
  // The little finger of the hand that does not strike the key, or whoever has its keys.
  const shifting = at(finger < 5 ? 12 : -2);
  const holding = ALT_GR.find(
    (one) => one > 4 && fingers.includes(one) && one !== finger && !(shift && one === shifting),
  );
  const hold: Gesture["hold"][number][] = [];
  const before: Modifier[] = [];
  const need = (key: Modifier, by: Finger | undefined) =>
    alone || by === undefined ? before.push(key) : hold.push({ key, finger: by });
  if (shift) need("shift", shifting);
  if (altGr) need("altGr", holding);
  return {
    code,
    finger,
    hand: handOf(finger),
    row: place.row,
    across: place.lane - from.lane,
    up: from.row - place.row,
    rest,
    hold,
    before,
  };
}

/**
 * One press after the other: what cannot be held down comes first, on a press of its own. It is the
 * Shift at the side of the key: a hand alone would go from one end of the keyboard to the other.
 */
export function pressesOf(layout: Pick<Layout, "shape" | "out">, chord: Chord): readonly Chord[] {
  const shift = sideOf(chord.code) === "left" ? "ShiftLeft" : "ShiftRight";
  return [
    ...describe(layout, chord).before.map((key) => plain(key === "shift" ? shift : "AltRight")),
    chord,
  ];
}

/** Fewer presses first, then fewer keys to hold, then the shorter reach: two rows move the hand. */
function effortOf(chords: readonly Chord[], layout: Layout): number {
  return chords.reduce((sum, chord) => {
    const { hold, before, across, up } = describe(layout, chord);
    return sum + 1000 + 100 * (hold.length + before.length) + Math.abs(across) + up * up;
  }, 0);
}

type Ways = ReadonlyMap<string, readonly Chord[]>;

const plain = (code: string): Chord => ({ code, shift: false, altGr: false });

/** The best way to every character of a keyboard. */
function waysOf(layout: Layout): Ways {
  const { keys, dead } = layout;
  const ways = new Map([
    [" ", [plain("Space")]],
    ["\n", [plain("Enter")]],
    ["\t", [plain("Tab")]],
    ["\b", [plain("Backspace")]],
  ]);
  const marks = new Map<string, Chord[]>();
  const offer = (to: Map<string, Chord[]>, character: string, chords: Chord[]) => {
    const best = to.get(character);
    if (!best || effortOf(chords, layout) < effortOf(best, layout)) to.set(character, chords);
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

/** The heaviest. Among those that are alike, the one of this system. */
function heaviest(
  layouts: readonly LayoutInfo[],
  platform: string,
  weight: (one: LayoutInfo) => number,
): string | undefined {
  const system = systemIn(platform);
  const near = (one: LayoutInfo) =>
    one.system === system ? 3 : one.system === "any" ? 2 : one.system === "mac" ? 0 : 1;
  return layouts
    .map((one) => ({ one, weight: weight(one) }))
    .filter((found) => found.weight > 0)
    .toSorted((a, b) => b.weight - a.weight || near(b.one) - near(a.one))[0]?.one.id;
}

/** The keyboard that gives these keys, or nothing if we do not have it. */
const layoutSaid = (layouts: readonly LayoutInfo[], platform: string, keys: Keys | undefined) =>
  keys &&
  heaviest(layouts, platform, (one) => {
    const alike = likeness(one, keys);
    return alike >= ALIKE ? alike : 0;
  });

/** The keyboard that a browser seems to have, by its keys, or else by its languages. */
export function layoutLike(
  layouts: readonly LayoutInfo[],
  platform: string,
  languages: readonly string[],
  keys?: Keys,
): string {
  const seen = layoutSaid(layouts, platform, keys);
  if (seen) return seen;
  for (const language of [...languages, "en"]) {
    // "en-GB" is nearer to "en-gb" than to "en".
    const named = heaviest(layouts, platform, ({ suggest = [] }) =>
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

const keysOf = (hints: Hints) => hints.keyboard?.getLayoutMap?.().catch(() => undefined);

/** The keyboard of this browser, if it says it, or a guess from its language and system. */
export async function guessLayout(layouts: readonly LayoutInfo[]): Promise<string> {
  const hints: Hints = navigator;
  return layoutLike(layouts, platformOf(hints), hints.languages, await keysOf(hints));
}

/** The keyboard of this browser, only if it says it, as Chromium does. */
export async function recognised(layouts: readonly LayoutInfo[]): Promise<string | undefined> {
  const hints: Hints = navigator;
  return layoutSaid(layouts, platformOf(hints), await keysOf(hints));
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
