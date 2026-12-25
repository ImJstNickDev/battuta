/** Keys and fingers in words: for the line under the text, and for whoever listens. */
import {
  type Chord,
  chordsFor,
  describe,
  type Finger,
  isThumb,
  type Modifier,
} from "../../learn/layouts";
import type { Layout } from "../../learn/types";
import { isDigit, padFinger } from "../../look/keypad";
import { m } from "../../paraglide/messages";

/** A screen reader may jump over a sign: those of every text have a name. */
const SIGNS: Readonly<Record<string, string>> = {
  ",": "comma",
  ".": "stop",
  ";": "semicolon",
  ":": "colon",
  "?": "question",
  "!": "exclamation",
  "'": "apostrophe",
  '"': "quote",
  "-": "hyphen",
};

const kindOf = (key: string) => {
  if (key === " ") return "space";
  if (key === "\n") return "enter";
  if (/^\p{Lu}/u.test(key)) return "capital";
  if (/^\p{L}/u.test(key)) return "letter";
  if (key === "0") return "zero";
  // `l'otto`, but `il sette`.
  if (key === "1" || key === "8") return "elided";
  return /^\p{Nd}/u.test(key) ? "digit" : key ? "sign" : "nothing";
};

/** `la s`, `lo spazio`, `la virgola`: the way it stands in a sentence. */
export function nameOf(key: string): string {
  const kind = kindOf(key);
  return kind === "sign"
    ? m.lesson_sign({ sign: SIGNS[key] ?? "", key })
    : m.lesson_key({ kind, key });
}

const fingerName = (finger: Finger) => m.lesson_finger({ finger: String(finger) });
/** Either thumb is good for the space bar. */
const strikerName = (finger: Finger) =>
  isThumb(finger) ? m.lesson_finger({ finger: "any" }) : fingerName(finger);

const modifierName = (key: Modifier, system: Layout["system"]) =>
  key === "shift" ? m.hands_shift() : m.hands_alt_gr({ system });

const inTurn = (names: readonly string[]) =>
  names.reduce((first, second) => m.lesson_then({ first, second }));

/** `indice sinistro, una riga sopra, un tasto più a destra` */
function wayTo(chord: Chord, layout: Layout): string {
  const { finger, across, up, hold, before, rest } = describe(layout, chord);
  const still = across === 0 && up === 0 && rest !== "Space";
  const way = still ? "rest" : up > 0 ? `up${up}` : up < 0 ? `down${-up}` : "";
  const how = [
    ...hold.map(({ key, finger: other }) => {
      const name = fingerName(other);
      const vowel = /^[aeiou]/u.test(name) ? "yes" : "no";
      return m.lesson_hold({ key: modifierName(key, layout.system), finger: name, vowel });
    }),
    m.lesson_way({ way, finger: strikerName(finger) }),
    ...(across === 0
      ? []
      : [m.lesson_across({ side: across > 0 ? "right" : "left", count: Math.abs(across) })]),
  ].join(", ");
  return inTurn([...before.map((key) => modifierName(key, layout.system)), how]);
}

/** `Maiusc, poi A`: only for what nobody is left to hold down meanwhile. */
export function oneByOne(layout: Layout, character: string): string {
  const chords = chordsFor(layout, character);
  if (chords.every((chord) => describe(layout, chord).before.length === 0)) return "";
  return inTurn(
    chords.flatMap((chord) => {
      const value = layout.keys[chord.code]?.[0];
      const key = typeof value === "string" ? value : (value?.dead ?? "");
      const names: string[] = describe(layout, chord).before.map((one) =>
        modifierName(one, layout.system),
      );
      // A comma at the end of a sentence would not be seen.
      return names.concat(kindOf(key) === "sign" ? nameOf(key) : key.toUpperCase());
    }),
  );
}

/** What to type and how: `f: indice sinistro, riga centrale.` Nothing if this keyboard has no way. */
export function directions(layout: Layout, key: string, pad = false): string {
  if (pad && isDigit(key))
    return m.lesson_next({
      letter: nameOf(key),
      how: m.lesson_pad({ finger: strikerName(padFinger(layout, key)) }),
    });
  const [first, second] = chordsFor(layout, key).map((chord) => wayTo(chord, layout));
  if (!first) return "";
  const how = second ? m.lesson_then({ first, second }) : first;
  return m.lesson_next({ letter: kindOf(key) === "letter" ? key : nameOf(key), how });
}

/** Only a word with something else than Latin consonants in it can be read. */
const canBeRead = (word: string) => /(?![b-df-hj-np-tv-xz])\p{L}/iu.test(word);

/** A group of letters that is not a word is spelled. */
export const spelled = (word: string): string =>
  canBeRead(word) && word.length > 2 ? word : Array.from(word).join(" ");

/** `il gatto dorme.`, and `f j f, j f j.` where nobody could tell the groups apart. */
export const lineOf = (line: string): string =>
  line
    .split(" ")
    .map((word) => (canBeRead(word) || !/^\p{L}{2,}$/u.test(word) ? word : `${spelled(word)},`))
    .join(" ")
    .replace(/,$/u, "")
    .replace(/[\p{L}\p{N}"]$/u, "$&.");
