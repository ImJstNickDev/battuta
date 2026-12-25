/** A small course for the tests, with every source that content/README.md lists. */
import type { Course, Stop, StopKind, Unit } from "./types";

interface Lesson {
  readonly kind: Unit["kind"];
  readonly keys?: string;
  readonly drill?: readonly string[];
  readonly source?: string;
}

/** What each unit of the path teaches, as the real course does, but with fewer steps. */
export const LESSONS: readonly Lesson[] = [
  { kind: "keys", keys: "fj" },
  { kind: "keys", keys: "dk" },
  { kind: "keys", keys: "sl" },
  { kind: "keys", keys: "a" },
  { kind: "drill", drill: ["asdf", "jkl"] },
  { kind: "keys", keys: "gh" },
  { kind: "words", source: "words:early" },
  { kind: "keys", keys: "ei" },
  { kind: "keys", keys: "ru" },
  { kind: "keys", keys: "wo" },
  { kind: "keys", keys: "qpty" },
  { kind: "drill", drill: ["fr", "ju", "de", "ki"] },
  { kind: "sentences", source: "sentences:early" },
  { kind: "keys", keys: "vm" },
  { kind: "keys", keys: "c," },
  { kind: "keys", keys: "x." },
  { kind: "keys", keys: "z-" },
  { kind: "keys", keys: "bn" },
  { kind: "words", source: "words:1-100" },
  { kind: "words", source: "words:101-400" },
  { kind: "words", source: "words:doubles" },
  { kind: "words", source: "words:with:ch,gh" },
  { kind: "words", source: "words:same-finger" },
  { kind: "words", source: "words:one-hand" },
  { kind: "words", source: "words:long" },
  { kind: "keys", keys: "àèéìòù", source: "words:with:à,è,é,ì,ò,ù" },
  { kind: "keys", keys: "'", source: "words:apostrophe" },
  { kind: "keys", keys: "JKLUIOPYHNM", source: "words:capitals" },
  { kind: "keys", keys: "FDSAGREWQTVCXZB", source: "words:capitals" },
  { kind: "words", source: "words:names" },
  { kind: "sentences", source: "sentences:everyday,absurd" },
  { kind: "marks", keys: "?!", source: "marks:?!" },
  { kind: "marks", keys: ':;"()', source: 'marks::;"()-' },
  { kind: "marks", keys: "47", source: "digits:47" },
  { kind: "marks", keys: "01235689", source: "digits:0123456789" },
  { kind: "marks", keys: "/", source: "digits:dates" },
  { kind: "marks", keys: "%", source: "digits:prices" },
  { kind: "words", source: "own" },
  { kind: "sentences", source: "sentences:all" },
  { kind: "texts", source: "sentences:facts" },
  { kind: "texts", source: "file:languages/$/branches/long.txt#1-5" },
  { kind: "texts", source: "file:languages/$/branches/names.txt#1-9" },
  { kind: "marks", keys: "{}[]<>=_&|+*#@$", source: "file:code/rust.txt#1-15" },
  { kind: "texts", source: "file:code/python.txt#16-30" },
  { kind: "texts", source: "file:code/terminal.tsv#1-39" },
];

export const KINDS: readonly StopKind[] = [
  "keys",
  "mix",
  "combos",
  "words",
  "sentences",
  "text",
  "review",
  "sprint",
  "rain",
  "echo",
  "beat",
  "challenge",
  "hard",
];

/** Every unit with a stop of every kind, three minutes each. */
export function smallCourse(language: string): Course {
  const known = new Set<string>();
  const units: Unit[] = [];
  for (const [index, { kind, keys = "", drill, source }] of LESSONS.entries()) {
    for (const key of keys) known.add(key);
    const id = `${language}.${index + 1}`;
    units.push({
      id,
      number: index + 1,
      kind,
      names: { en: id },
      keys: Array.from(keys),
      known: new Set(known),
      stops: KINDS.map((one, at): Stop => ({ id: `${id}.${at + 1}`, kind: one, minutes: 3 })),
      ...(source && { source: source.replace("$", language) }),
      ...(drill && { drill }),
      // Sections of nine units.
      group: `${language}.${Math.floor(index / 9)}`,
    });
  }
  const sections = [...new Set(units.map(({ group }) => group))].map((id) => ({
    id,
    names: { en: id },
    units: units.filter(({ group }) => group === id),
  }));
  return { language, version: 1, sections, units, branches: [] };
}
