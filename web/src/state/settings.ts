/** The settings that a page can trust, out of the ones that some version of the app has written. */
import { ITEMS } from "../game/shop";
import type { Slot } from "../game/types";
import { LANGUAGES, LAYOUTS } from "../learn/content";
import { FINGERS, isThumb } from "../learn/layouts";
import { DEFAULTS, type Settings } from "../model";
import { isLocale } from "../paraglide/runtime";

type Check<Value> = (value: unknown) => value is Value;

const oneOf =
  <const Value>(...values: Value[]): Check<Value> =>
  (value): value is Value =>
    values.some((one) => one === value);

const isFlag = oneOf(true, false);
const isText = (value: unknown): value is string => typeof value === "string";
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isFinger = oneOf(...FINGERS);

/** What everybody has, or a thing of the shop that this version can draw. */
const worn =
  (slot: Slot): Check<string> =>
  (value): value is string =>
    value === "plain" || ITEMS.some((item) => item.slot === slot && item.id === value);

/** Text three times as large still leaves room for a word on a small screen. */
const [SMALLEST, LARGEST] = [0.5, 3];

const CHECKS: { readonly [Key in keyof Settings]: Check<Settings[Key]> } = {
  locale: (value): value is string => value === "" || isLocale(value),
  language: (value): value is string => LANGUAGES.some(({ code }) => code === value),
  layout: (value): value is string => LAYOUTS.some(({ id }) => id === value),
  path: oneOf("steps", "road"),
  manner: oneOf("stop", "flow", "word"),
  theme: oneOf("auto", "light", "dark"),
  size: (value): value is number =>
    typeof value === "number" && value >= SMALLEST && value <= LARGEST,
  fingers: (value): value is readonly number[] =>
    Array.isArray(value) &&
    value.every(isFinger) &&
    // Somebody has to strike the keys, and a thumb cannot.
    FINGERS.some((finger) => !isThumb(finger) && !value.includes(finger)),
  hands: oneOf("always", "new", "never"),
  count: oneOf("row", "speed", "none"),
  motion: oneOf("auto", "less"),
  unit: oneOf("words", "letters"),
  sounds: (value): value is Settings["sounds"] =>
    isRecord(value) && isFlag(value["mistake"]) && isFlag(value["end"]) && isFlag(value["keys"]),
  volume: oneOf("low", "middle", "high"),
  ball: worn("ball"),
  metronome: worn("metronome"),
  colours: worn("colours"),
  voice: worn("voice"),
  trail: worn("trail"),
  party: worn("party"),
  typeface: worn("typeface"),
  title: (value): value is string => value === "" || worn("title")(value),
  plate: worn("plate"),
  shown: (value): value is readonly string[] => Array.isArray(value) && value.every(isText),
  boards: isFlag,
  duels: isFlag,
  branch: (value): value is Settings["branch"] =>
    isRecord(value) && Object.values(value).every(isText),
  code: isText,
  digits: oneOf("row", "keypad"),
  compare: isFlag,
  form: oneOf("feminine", "masculine", "neutral"),
  level: isFlag,
  everyday: isFlag,
};

export const isSetting = (key: string): key is keyof Settings => Object.hasOwn(CHECKS, key);

/**
 * What is unknown here, or makes no sense, stays as it is where it is kept: another version of the
 * app may understand it. `guess` is for what nobody has chosen yet.
 */
export function settingsIn(
  stored: ReadonlyMap<string, unknown>,
  guess: Partial<Settings> = {},
): Settings {
  const known = Array.from(stored).filter(([key, value]) => isSetting(key) && CHECKS[key](value));
  return { ...DEFAULTS, ...guess, ...Object.fromEntries(known) };
}
