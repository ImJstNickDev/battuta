/** Choices that look like chance and always come out the same. */

/**
 * 32 bits out of a text: FNV-1a of its UTF-8 bytes, then the final mix of MurmurHash3, without
 * which similar texts would give similar numbers.
 */
export function hash(text: string): number {
  let bits = 0x811c9dc5;
  const add = (byte: number) => {
    bits = Math.imul(bits ^ byte, 0x01000193);
  };
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x80) add(code);
    else {
      if (code < 0x800) add(0xc0 | (code >> 6));
      else {
        if (code < 0x10000) add(0xe0 | (code >> 12));
        else {
          add(0xf0 | (code >> 18));
          add(0x80 | ((code >> 12) & 0x3f));
        }
        add(0x80 | ((code >> 6) & 0x3f));
      }
      add(0x80 | (code & 0x3f));
    }
  }
  return mix(bits);
}

function mix(bits: number): number {
  bits = Math.imul(bits ^ (bits >>> 16), 0x85ebca6b);
  bits = Math.imul(bits ^ (bits >>> 13), 0xc2b2ae35);
  return (bits ^ (bits >>> 16)) >>> 0;
}

/** Numbers from 0 to 1, always the same after the same seed. */
export type Dice = () => number;

export function diceOf(seed: string): Dice {
  let state = hash(seed);
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    return mix(state) / 2 ** 32;
  };
}

export const pick = <Item>(dice: Dice, items: readonly Item[]): Item | undefined =>
  items[Math.floor(dice() * items.length)];

export function shuffled<Item>(dice: Dice, items: readonly Item[]): Item[] {
  const left = [...items];
  const all: Item[] = [];
  while (left.length > 0) {
    // The last one takes the place of the chosen one, so that nothing else has to move.
    const [chosen] = left.splice(Math.floor(dice() * left.length), 1, ...left.slice(-1));
    left.pop();
    if (chosen !== undefined) all.push(chosen);
  }
  return all;
}

/** Every item once, in any order. */
export function* once<Item>(dice: Dice, items: readonly Item[]): Generator<Item> {
  yield* shuffled(dice, items);
}

/** Every item once, then all of them again. Ends only when there are none. */
export function* forever<Item>(dice: Dice, items: readonly Item[]): Generator<Item> {
  while (items.length > 0) yield* shuffled(dice, items);
}

/** The first ones, and the others when they are over. */
export function* chain<Item>(...all: readonly Iterable<Item>[]): Generator<Item> {
  for (const one of all) yield* one;
}

/** Now from one, now from another, each as often as its share says. */
export function* braid<Item>(
  dice: Dice,
  ...strands: readonly (readonly [share: number, items: Iterator<Item>])[]
): Generator<Item> {
  let left = strands.filter(([share]) => share > 0);
  while (left.length > 0) {
    let spot = dice() * left.reduce((sum, [share]) => sum + share, 0);
    const chosen = left.find(([share]) => (spot -= share) < 0) ?? left[0];
    if (!chosen) return;
    const next = chosen[1].next();
    if (next.done) left = left.filter((strand) => strand !== chosen);
    else yield next.value;
  }
}
