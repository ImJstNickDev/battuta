/** Loads the pieces of `content/` that a page needs, once. Each is a file with a name of its own. */
import { languages, layouts, parts } from "virtual:content";
import { type CourseFile, readCourse } from "./course";
import type { LayoutInfo } from "./layouts";
import { hideableIn, recordsOf } from "./records";
import type { Course, Layout, Names } from "./types";

export type { LayoutInfo };

export interface LanguageInfo {
  readonly code: string;
  /** Its own name, and those that `language.json` has in the languages of the interface. */
  readonly names: Names;
  /** The marks that have a space before them, as `?` in French. */
  readonly spaced?: string;
  /**
   * What people write in place of what their keyboard lacks: a sign, or `accent`, the one of the
   * last letter of a word.
   */
  readonly missing?: Readonly<Record<string, string>>;
}

/** Typing languages, in the order in which they are offered. */
export const LANGUAGES: readonly LanguageInfo[] = languages;

export const LAYOUTS: readonly LayoutInfo[] = layouts;

/** Makes a value only once. What failed, such as a download, is tried again the next time. */
export function keepIn<Value>(
  all: Map<string, Promise<any>>,
  name: string,
  make: () => Promise<Value>,
): Promise<Value> {
  let value: Promise<Value> | undefined = all.get(name);
  if (!value) {
    value = make();
    all.set(name, value);
    value.catch(() => all.delete(name));
  }
  return value;
}

const kept = new Map<string, Promise<any>>();

/** What a part holds. */
const keep = <Value>(name: string, read: (part: any) => Value): Promise<Value> =>
  keepIn(kept, name, async () => {
    const load = parts[name];
    if (!load) throw new Error(`content/ has no ${name}`);
    return read((await load()).default);
  });

export const hasPart = (name: string): boolean => name in parts;

export const loadCourse = (language: string): Promise<Course> =>
  keep(`languages/${language}/course`, (file: CourseFile) => readCourse(file));

const loadKeys = (id: string) => keep(`layouts/${id}`, (layout: Layout) => layout);

const gripped = new Map<string, Promise<Layout>>();

/** A keyboard, for whoever does not use the fingers that are `out`: the same one every time. */
export const loadLayout = (id: string, out: readonly number[] = []): Promise<Layout> =>
  out.length === 0
    ? loadKeys(id)
    : keepIn(gripped, `${id} ${out.join("")}`, async () => ({ ...(await loadKeys(id)), out }));

/** A file of `content/`, by its path without the ending, as text. */
export const loadText = (name: string): Promise<string> => keep(name, String);

const linesIn = (name: string): Promise<readonly string[]> =>
  keep(name, (text) => String(text).split("\n").filter(Boolean));

/** Real words for the first units, when few letters are known. The most frequent first. */
export const loadEarly = (language: string) => linesIn(`languages/${language}/early`);

/** Short words that can stand before a full stop, or be all that somebody says: `ciao`, `domani`. */
export const loadAlone = (language: string) => linesIn(`languages/${language}/alone`);

/** People and places that everybody knows, the best known first. */
export const loadNames = (language: string) => linesIn(`languages/${language}/names`);

/** The thousand most frequent words, the most frequent first. */
export const loadCommon = (language: string) => linesIn(`languages/${language}/words`);

/** The words after the first thousand. */
export const loadRare = (language: string) => linesIn(`languages/${language}/words-rare`);

/** Short phrases with places for numbers, each after its kind and a tab. */
export const loadNumbers = (language: string) => linesIn(`languages/${language}/numbers`);

export interface Sentence {
  readonly text: string;
  /** `absurd`, `everyday`, `proverbs`, `facts`, `early`, `exam`, or a kind added later. In the branches, the name of the file. */
  readonly kind: string;
}

/** Only for who asks for them: easier copies of the others, and the reserve of the official tests. */
export const APART: readonly string[] = ["early", "exam"];

/** The kinds of sentences of a language, those apart too. */
const kindsOf = (language: string) => {
  const folder = `languages/${language}/sentences/`;
  return Object.keys(parts)
    .filter((name) => name.startsWith(folder))
    .map((name) => ({ name, kind: name.slice(folder.length).split("-")[0] ?? "" }));
};

/** The names of the kinds of sentences of a language, also those apart. */
export const sentenceKinds = (language: string): string[] => [
  ...new Set(kindsOf(language).map(({ kind }) => kind)),
];

/** Sentences of some kinds. Without any, all of them except those apart. */
export async function loadSentences(
  language: string,
  kinds: readonly string[] = [],
): Promise<readonly Sentence[]> {
  const files = kindsOf(language).filter(({ kind }) =>
    kinds.length > 0 ? kinds.includes(kind) : !APART.includes(kind),
  );
  const lists = await Promise.all(files.map(({ name }) => linesIn(name)));
  return lists.flatMap((texts, index) =>
    texts.map((text) => ({ text, kind: files[index]?.kind ?? "" })),
  );
}

/** All that the administrators can hide: every sentence, and what the branches have. */
export async function loadHideable(language: string): Promise<readonly Sentence[]> {
  const folder = `languages/${language}/branches/`;
  const names = Object.keys(parts).filter((name) => name.startsWith(folder));
  const [sentences, ...texts] = await Promise.all([
    loadSentences(language, sentenceKinds(language)),
    ...names.map(loadText),
  ]);
  const pieces = texts.flatMap((text, index) =>
    recordsOf(text)
      .flatMap(hideableIn)
      .map((piece) => ({ text: piece, kind: names[index]?.slice(folder.length) ?? "" })),
  );
  return [...sentences, ...pieces];
}

/** The page that proves each fact, by its sentence. */
export async function loadSources(language: string): Promise<ReadonlyMap<string, string>> {
  const files = Object.keys(parts).filter((name) =>
    name.startsWith(`languages/${language}/sources/`),
  );
  const lists = await Promise.all(files.map(linesIn));
  return new Map(
    lists.flat().map((line) => {
      const [text = "", address = ""] = line.split("\t");
      return [text, address];
    }),
  );
}

/** What is known of a book before any of its text is here. */
export interface BookList {
  readonly title: string;
  readonly author: string;
  readonly note?: Names;
  readonly chapters: readonly {
    readonly title: string;
    /** How many paragraphs, and how many letters. */
    readonly count: number;
    readonly letters: number;
    readonly load: () => Promise<{ default: string }>;
  }[];
}

export const loadBookList = (id: string): Promise<BookList> =>
  keep(`books/${id}`, (list: BookList) => list);
