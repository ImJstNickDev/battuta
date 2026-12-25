/** What can be asked of a keyboard and of a person, and how a text gives way to them. */
import { LANGUAGES } from "./content";
import { charactersOf } from "./layouts";
import type { Layout } from "./types";

const known = new WeakMap<Layout, ReadonlySet<string>>();

/** Every character that a keyboard can type inside a line, the space too. Always the same set. */
export function typable(layout: Layout): ReadonlySet<string> {
  let all = known.get(layout);
  if (!all) {
    all = new Set(charactersOf(layout).filter((character) => character >= " "));
    known.set(layout, all);
  }
  return all;
}

export function madeOf(text: string, allowed: ReadonlySet<string>): boolean {
  for (const character of text) if (character !== " " && !allowed.has(character)) return false;
  return true;
}

const PLAIN = /^\p{ASCII}*$/u;
/** Perhaps a letter with an accent, at the end of its word. */
const LAST_LETTER = /[^\p{ASCII}](?!\p{L})/gu;

/**
 * How people write a language on a keyboard that lacks some of its characters: `perché` becomes
 * `perche'`. What has no rule stays as it is, and whoever calls leaves out what cannot be typed.
 */
export function spelt(text: string, language: string, keyboard: ReadonlySet<string>): string {
  // Nearly all of the words and sentences, and there are thousands of them.
  if (PLAIN.test(text)) return text;
  const missing = LANGUAGES.find(({ code }) => code === language)?.missing;
  if (!missing || madeOf(text, keyboard)) return text;
  const { accent: mark, ...signs } = missing;
  let result = text;
  for (const [sign, word] of Object.entries(signs))
    if (!keyboard.has(sign)) result = result.replaceAll(sign, word);
  return result.replaceAll(LAST_LETTER, (letter) => {
    const [base = "", accent = ""] = letter.normalize("NFD");
    const has = !mark || keyboard.has(letter) || !/^[\u0300\u0301]$/u.test(accent);
    return has ? letter : base + mark;
  });
}

const upperFirst = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * A sentence as somebody can type it who does not know every character yet, or nothing when it has
 * to wait. It can do without its capital, if that is no name, and without its full stop, which
 * does for `!` too. A question without its mark, or a sentence without its commas, reads badly.
 */
export function fitted(
  sentence: string,
  allowed: ReadonlySet<string>,
  words: ReadonlySet<string>,
): string | undefined {
  let text = sentence;
  const first = text.charAt(0);
  if (!allowed.has(first) && first !== first.toLowerCase()) {
    text = first.toLowerCase() + text.slice(1);
    const [word = ""] = /^[\p{L}']+/u.exec(text) ?? [];
    // "I'm" is in the list with its capital. "L'acqua" is not there, but an article is no name.
    const common =
      words.has(word) || (/^\p{L}+'\p{Ll}/u.test(word) && !words.has(upperFirst(word)));
    if (!common) return undefined;
  }
  const last = text.at(-1) ?? "";
  if ((last === "." || last === "!") && !allowed.has(last) && text.at(-2) !== ".")
    text = text.slice(0, -1).trimEnd() + (allowed.has(".") ? "." : "");
  return madeOf(text, allowed) ? text : undefined;
}

/** Characters of books and word processors, and what the keys have in their place. */
const LOOKALIKES: readonly (readonly [RegExp, string])[] = [
  [/[“”„‟«»″]/gu, '"'],
  [/[‘’‚‛‹›′`´]/gu, "'"],
  [/(?<=\p{L}) ?[—―] ?(?=\p{L})/gu, " - "],
  [/[–—―‒‐‑−]/gu, "-"],
  [/…/gu, "..."],
  // A face goes with the space before it, or the full stop after it would stand alone.
  [/\s*(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)/gu, ""],
  [/\p{Cf}|\p{Variation_Selector}/gu, ""],
  [/→/gu, "->"],
  [/×/gu, "x"],
  [/ß/gu, "ss"],
  [/æ/gu, "ae"],
  [/Æ/gu, "Ae"],
  [/œ/gu, "oe"],
  [/Œ/gu, "Oe"],
  [/ø/gu, "o"],
  [/Ø/gu, "O"],
  [/ł/gu, "l"],
  [/Ł/gu, "L"],
  [/\s+/gu, " "],
  [/\p{Cc}/gu, ""],
];

/** The same text with the plain characters of a keyboard: straight quotes, short dashes. */
export function plain(text: string): string {
  let result = text
    .normalize("NFC")
    .replaceAll(/[ﬀ-ﬆ]/gu, (one) => one.normalize("NFKC"))
    // `2½` is not `21/2`.
    .replaceAll(/(\d?)([¼-¾⅐-⅞])/gu, (_, before: string, one: string) =>
      [before, one.normalize("NFKC").replace("⁄", "/")].filter(Boolean).join(" "),
    );
  for (const [odd, usual] of LOOKALIKES) result = result.replaceAll(odd, usual);
  return result.trim();
}

/**
 * What a keyboard types in place of a text, as long as the text itself: `È` becomes `E`. What has
 * no letter of its own there becomes `?`, and is told in `odd`.
 */
export function adapted(
  text: string,
  allowed: ReadonlySet<string>,
): { readonly text: string; readonly odd: string } {
  if (madeOf(text, allowed)) return { text, odd: "" };
  const odd = new Set<string>();
  const result = Array.from(text, (character) => {
    if (allowed.has(character)) return character;
    const base = character.normalize("NFD").replaceAll(/\p{M}/gu, "");
    if (base.length === character.length && allowed.has(base)) return base;
    odd.add(character);
    return "?".repeat(character.length);
  }).join("");
  return { text: result, odd: [...odd].join("") };
}

/**
 * For a text that somebody else has chosen: the key to press for each character that a keyboard
 * lacks. As in `adapted`, `è` is `e`, and `€` is `?`: nobody may get stuck on a sign.
 */
export function insteadOf(lines: readonly string[], layout: Layout): ReadonlyMap<string, string> {
  const keys = typable(layout);
  const letters = new Map<string, string>();
  for (const character of new Set(lines.join(""))) {
    const { text } = adapted(character, keys);
    if (text !== character) letters.set(character, text);
  }
  return letters;
}
