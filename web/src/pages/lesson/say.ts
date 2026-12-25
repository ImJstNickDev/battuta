/** Keys and fingers in words: for the line under the text, and for whoever listens. */
import { type Chord, chordsFor, describe, type Finger } from "../../learn/layouts";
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

/** `indice sinistro, una riga sopra, un tasto più a destra` */
function wayTo(chord: Chord, { shape, system }: Layout): string {
  const { finger, across, up, hold, rest } = describe(chord, shape);
  const still = across === 0 && up === 0 && rest !== "Space";
  const way = still ? "rest" : up > 0 ? `up${up}` : up < 0 ? `down${-up}` : "";
  return [
    ...hold.map(({ key, finger: other }) =>
      m.lesson_hold({
        key: key === "shift" ? m.hands_shift() : m.hands_alt_gr({ system }),
        finger: other === 5 ? m.lesson_thumb_right() : fingerName(other),
      }),
    ),
    m.lesson_way({ way, finger: fingerName(finger) }),
    ...(across === 0
      ? []
      : [m.lesson_across({ side: across > 0 ? "right" : "left", count: Math.abs(across) })]),
  ].join(", ");
}

/** What to type and how: `f: indice sinistro, riga centrale.` Nothing if this keyboard has no way. */
export function directions(layout: Layout, key: string, pad = false): string {
  if (pad && isDigit(key))
    return m.lesson_next({
      letter: nameOf(key),
      how: m.lesson_pad({ finger: fingerName(padFinger(key)) }),
    });
  const [first, second] = chordsFor(layout, key).map((chord) => wayTo(chord, layout));
  if (!first) return "";
  const how = second ? m.lesson_then({ first, second }) : first;
  return m.lesson_next({ letter: kindOf(key) === "letter" ? key : nameOf(key), how });
}

/** A group of Latin consonants is spelled: only a word with something else in it can be read. */
export const spelled = (word: string): string =>
  /(?![b-df-hj-np-tv-xz])\p{L}/iu.test(word) && word.length > 2 ? word : Array.from(word).join(" ");
