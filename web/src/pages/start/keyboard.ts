/** Which keyboard somebody has, from the three keys at the right of the L. */
import type { LayoutInfo } from "../../learn/content";
import type { KeyValue, Layout } from "../../learn/types";

/** The keys to press, one after the other. Where the third should be, some keyboards have Enter. */
export const ASKED = ["Semicolon", "Quote", "Backslash"] as const;
const ENTER = "Enter";

export interface Pressed {
  /** `KeyboardEvent.code`: the place of the key. */
  readonly code: string;
  /** `KeyboardEvent.key`: what it types, `Dead` for a mark that waits for the next letter. */
  readonly key: string;
}

/** Whether a press is the one that was asked for. */
export const isAsked = ({ code }: Pressed, index: number): boolean =>
  code === ASKED[index] || (index === 2 && code === ENTER);

const says = (value: KeyValue | undefined, key: string): boolean =>
  typeof value === "string" ? value === key.toLowerCase() : key === "Dead" && value?.dead != null;

/** What stands on one of the three keys: nothing on Enter, which has its own name. */
export function writtenOn({ keys, shape }: Layout, index: number): string | undefined {
  const code = ASKED[index];
  if (code === undefined || (index === 2 && shape === "ansi")) return undefined;
  const value = keys[code]?.[0];
  return typeof value === "string" ? value : value?.dead;
}

/**
 * The keyboard that types those three keys, or nothing if we do not have it. Two may differ only
 * elsewhere: then the shape decides, and then their order.
 */
export function layoutOf(pressed: readonly Pressed[], layouts: readonly Layout[]) {
  const shape = pressed[2]?.code === ENTER ? "ansi" : "iso";
  const same = layouts.filter(({ keys }) =>
    pressed.every(({ code, key }) => code === ENTER || says(keys[code]?.[0], key)),
  );
  // An Italian keyboard always has a key before Enter: whoever pressed Enter has jumped over it.
  return same.find((layout) => layout.shape === shape) ?? same[0];
}

/** `uk-windows` is `uk`, on Windows. */
const familyOf = (id: string): string => id.replace(/-(?:windows|linux|mac)$/u, "");

/** The keyboards that a computer may have, one for each family, the guess first. */
export function layoutsLike(guess: string, all: readonly LayoutInfo[], system: string): string[] {
  const best = new Map<string, LayoutInfo>();
  /** The other British keyboards differ only in what AltGr gives. */
  const near = system === "mac" ? [system, "any"] : [system, "any", "windows"];
  const rank = (one: LayoutInfo) => near.indexOf(one.system);
  for (const one of all) {
    if (rank(one) < 0) continue;
    const family = familyOf(one.id);
    const other = best.get(family);
    if (!other || rank(one) < rank(other)) best.set(family, one);
  }
  const ids = Array.from(best.values(), ({ id }) => id).filter((id) => id !== guess);
  return [guess, ...ids];
}
