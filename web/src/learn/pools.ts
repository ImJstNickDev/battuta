/**
 * The words and the sentences that a unit can use: what its `source` asks for, among those that
 * the person and the keyboard can type. content/README.md lists the sources.
 */
import {
  hasPart,
  keepIn,
  LANGUAGES,
  loadAlone,
  loadCommon,
  loadEarly,
  loadNames,
  loadNumbers,
  loadRare,
  loadSentences,
  loadText,
} from "./content";
import { blend, fingersOn, handsOn, inTurns, oneHanded, placed, resting } from "./groups";
import { type Dice, pick, shuffled } from "./random";
import { hideableIn, type TextRecord, recordsOf } from "./records";
import { codeOf } from "./sentences";
import { fitted, madeOf, spelt } from "./typable";
import type { Layout, Names, Unit } from "./types";

/** Whom a text is for: what every pool has to respect. */
export interface Reader {
  readonly language: string;
  readonly unit: Unit;
  readonly layout: Layout;
  /** What the person knows and the keyboard has. */
  readonly allowed: ReadonlySet<string>;
  /** What the keyboard has. */
  readonly keyboard: ReadonlySet<string>;
  readonly hidden: ReadonlySet<string>;
  readonly slow: readonly string[];
}

/** `main` is what the unit is about, `rest` what goes well with it. */
export interface Pool {
  readonly main: readonly string[];
  readonly rest: readonly string[];
}

/** Less than this is not enough for a text of its own. */
export const FEW = 20;
/** Below this, the words of a movement are not enough for a unit. */
const SOME = 12;
/** Beyond this, words are rarer than a lesson needs. */
const MANY = 500;
/** Beyond this, names are the ones of small villages and old legends. */
const NAMES = 150;

export const isLetter = (character: string) => /^[\p{Ll}\p{Lo}]$/u.test(character);

/** Pairs count the space too: the way from a word to the next one can be slow as well. */
export const hasAny = (text: string, parts: readonly string[]) => {
  const spaced = ` ${text} `;
  return parts.some((part) => spaced.includes(part));
};

function split(items: readonly string[], test: (item: string) => boolean): Pool {
  const main: string[] = [];
  const rest: string[] = [];
  for (const item of items) (test(item) ? main : rest).push(item);
  return { main, rest };
}

const remembered = new WeakMap<ReadonlySet<string>, Map<string, Promise<any>>>();

/** What somebody can type of a long list is worked out once for each set of characters. */
export function remember<Value>(
  allowed: ReadonlySet<string>,
  name: string,
  make: () => Promise<Value>,
): Promise<Value> {
  const mine = remembered.get(allowed) ?? new Map<string, Promise<any>>();
  remembered.set(allowed, mine);
  return keepIn(mine, name, make);
}

const typableWords = ({ language, allowed }: Pick<Reader, "language" | "allowed">) =>
  remember(allowed, `words ${language}`, async () =>
    (await dictionary(language)).filter((word) => madeOf(word, allowed)),
  );

/* Words */

const dictionaries = new Map<string, readonly string[]>();

/** Every word of a language: the most frequent first, then the ones of the first units. */
async function dictionary(language: string): Promise<readonly string[]> {
  let all = dictionaries.get(language);
  if (!all) {
    const lists = [loadCommon(language), loadRare(language), loadEarly(language)];
    all = [...new Set((await Promise.all(lists)).flat())];
    dictionaries.set(language, all);
  }
  return all;
}

/** Keys of two rows, and the space: up to here the early words are enough, if they are not few. */
const TWO_ROWS = 21;

/** The words that can be typed. The big list is loaded only when the early one is not enough. */
export async function vocabulary(
  { language, allowed }: Pick<Reader, "language" | "allowed">,
  keys: readonly string[] = [],
): Promise<readonly string[]> {
  const letters = keys.filter(isLetter);
  const early = (await loadEarly(language)).filter((word) => madeOf(word, allowed));
  const enough = letters.length === 0 ? early : early.filter((word) => hasAny(word, letters));
  // On the first row the long list has nothing to add.
  if (allowed.size <= 12 || (allowed.size <= TWO_ROWS && enough.length >= FEW)) return early;
  return typableWords({ language, allowed });
}

const DOUBLE = /(\p{L})\1/u;

const inSentences = new Map<string, Promise<readonly string[]>>();

/** Words inside the sentences, as they are written there: `l'acqua`, `Helsinki`. */
const wordsInSentences = (language: string, test: RegExp): Promise<readonly string[]> =>
  keepIn(inSentences, `${language} ${test.source}`, () => findInSentences(language, test));

/**
 * Words that mean something alone. Not the first of a sentence, whose capital says nothing, not
 * half a name, "Rapa" and "Nui" or the "Mare" of "Mare del Nord", and not "Mrs" or "St".
 */
const insideOf = (sentence: string): string[] =>
  Array.from(
    sentence.matchAll(
      /(?<=\p{L},? )(?<!\p{Lu}[\p{L}']* )(?!(?:Mrs?|Ms|Dr|St)\b)\p{L}[\p{L}']*(?![\p{L}'-]| (?:of (?:the )?|d\p{Ll}{1,4}[ '])?\p{Lu})|(?<=\p{L},? )\p{Ll}[\p{L}']*/gu,
    ),
    ([word]) => word,
  );

async function findInSentences(language: string, test: RegExp): Promise<readonly string[]> {
  const sentences = (await loadSentences(language)).map(({ text }) => text);
  const names = `languages/${language}/branches/names`;
  if (hasPart(names))
    sentences.push(...recordsOf(await loadText(names)).flatMap(({ lines }) => lines));
  const counts = new Map<string, number>();
  for (const sentence of sentences)
    for (const word of insideOf(sentence))
      if (test.test(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  // "Street" and "Chicken" are capitals of one sentence, "Sun" and "Earth" are names in many.
  const plain = new Set(await dictionary(language));
  return [...counts]
    .filter(([word, count]) => {
      const small = word.toLowerCase();
      return word === small ? count > 1 : count > 2 || !plain.has(small);
    })
    .toSorted(([, a], [, b]) => b - a)
    .map(([word]) => word);
}

/** Names met in the sentences, for a language that has no list of them. */
export const namesMet = async ({ language, allowed }: Pick<Reader, "language" | "allowed">) =>
  (await wordsInSentences(language, /^\p{Lu}\p{Ll}/u))
    .filter((word) => madeOf(word, allowed))
    .slice(0, NAMES);

export const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** The words of a source such as `words:doubles`. */
async function wordsOf(reader: Reader, source: string): Promise<Pool> {
  const { language, allowed, layout } = reader;
  const [, from, to] = /^(\d+)-(\d+)$/u.exec(source) ?? [];
  if (from) {
    const last = Number(to);
    const list = last <= 1000 ? await loadCommon(language) : await dictionary(language);
    const slice = (start: number, end: number) =>
      list.slice(start, end).filter((word) => madeOf(word, allowed));
    return { main: slice(Number(from) - 1, last), rest: slice(0, Number(from) - 1) };
  }
  const can = await typableWords(reader);
  const of = async (test: RegExp) =>
    (await wordsInSentences(language, test)).filter((word) => madeOf(word, allowed));
  const some = (test: (word: string) => boolean): Pool => {
    const main: string[] = [];
    const rest: string[] = [];
    for (const word of can) {
      if (main.length >= MANY) break;
      if (test(word)) main.push(word);
      else if (rest.length < MANY) rest.push(word);
    }
    return { main, rest };
  };
  if (source === "doubles") return some((word) => DOUBLE.test(word));
  if (source === "long") {
    const { main, rest } = some((word) => word.length >= 9);
    return { main, rest: rest.filter((word) => word.length > 5) };
  }
  if (source === "apostrophe") {
    const pool = some((word) => word.includes("'"));
    // "the king's", and not "the sow's": the words around the apostrophe are common ones.
    const common = new Set(can.slice(0, 2000));
    const met = (await of(/\p{L}'\p{L}{2}|\p{L}{2}'\p{L}/u)).filter((word) =>
      word.split("'").some((part) => part.length > 2 && common.has(part)),
    );
    return { ...pool, main: [...new Set([...pool.main, ...met])] };
  }
  if (source === "names") {
    const known = hasPart(`languages/${language}/names`)
      ? (await loadNames(language)).filter((word) => madeOf(word, allowed))
      : [];
    return { ...some(() => false), main: known.length > FEW ? known : await namesMet(reader) };
  }
  if (source === "capitals") {
    const frequent = can.filter((word) => word.length > 2).slice(0, MANY);
    return { main: frequent.map(capital).filter((word) => madeOf(word, allowed)), rest: frequent };
  }
  if (source === "one-hand") {
    const handOf = handsOn(layout);
    return some((word) => word.length > 3 && oneHanded(word, handOf));
  }
  if (source === "same-finger") {
    const fingerOn = fingersOn(layout);
    return some((word) => {
      const fingers = Array.from(word, fingerOn);
      return fingers.some(
        (finger, index) => finger === fingers[index - 1] && word[index] !== word[index - 1],
      );
    });
  }
  if (source.startsWith("with:")) {
    const groups = source.slice(5).split(",");
    return some((word) => hasAny(word, groups));
  }
  throw new Error(`Unknown source: words:${source}`);
}

/** What stands before a mark: in French, `Tu viens ?` has a space there. */
const gapBefore = (mark: string, language: string) =>
  LANGUAGES.find(({ code }) => code === language)?.spaced?.includes(mark) ? " " : "";

/** A word with the mark, or with the capital, that is to be learnt. */
function dressed(word: string, key: string, other: string, language: string): string {
  if (key !== key.toLowerCase() && key.toLowerCase() === word.charAt(0)) return capital(word);
  if (".,;:!?%".includes(key)) return word + gapBefore(key, language) + key;
  if (key === '"' || key === "'") return key + word + key;
  if ("()[]{}<>".includes(key)) {
    const at = "()[]{}<>".indexOf(key) & ~1;
    return "()[]{}<>".charAt(at) + word + "()[]{}<>".charAt(at + 1);
  }
  return "_+=*&|".includes(key) ? word + key + other : key + word;
}

/**
 * Words with the keys that the unit teaches, and the others. In a `drill` some words are so short
 * that a mark is one letter in three: too many full stops for a text of words.
 */
export async function newWords(reader: Reader, dice: Dice, drill = false): Promise<Pool> {
  const { unit, allowed } = reader;
  if (isCode(unit)) {
    const { main } = await wordPool(reader, dice);
    return split(main, (piece) => hasAny(piece, unit.keys));
  }
  const ofFile = unit.source?.startsWith("file:") ?? false;
  const words = ofFile ? (await wordPool(reader, dice)).main : await vocabulary(reader, unit.keys);
  const letters = unit.keys.filter(isLetter);
  const pool = split(words, (word) => letters.length === 0 || hasAny(word, letters));
  const others = unit.keys.filter((key) => !isLetter(key) && key.trim());
  if (others.length === 0)
    return { main: pool.main.slice(0, MANY), rest: pool.rest.slice(0, MANY) };

  const extra: string[] = [];
  if (others.includes("'") && !ofFile)
    extra.push(...(await wordsOf(reader, "apostrophe")).main.filter((word) => word.length < 8));
  const digits = others.filter((key) => /\d/u.test(key)).join("");
  if (digits) extra.push(...bareNumbers(digits, allowed, dice));
  // Nobody ends a sentence with "del", or asks "la?".
  const alone = hasPart(`languages/${reader.language}/alone`)
    ? (await loadAlone(reader.language)).filter((word) => madeOf(word, allowed))
    : [];
  const short =
    alone.length > FEW
      ? alone
      : words.filter((word) => word.length > 1 && word.length < 6).slice(0, 200);
  // With the new letter too, where there is one: "ex." and "taxi." teach both keys at once.
  const tiny = drill
    ? [
        ...(letters.length > 0 ? pool.main.filter((word) => word.length < 6).slice(0, 20) : []),
        ...short.filter((word) => word.length < (short === alone ? 5 : 3)),
      ]
    : [];
  others.forEach((key, index) => {
    // Digits have their numbers. The apostrophe has its words: nobody writes 'un' for "un".
    if (/\d/u.test(key) || (key === "'" && extra.length > FEW)) return;
    const mine = /\p{Lu}/u.test(key)
      ? words.filter((word) => word.startsWith(key.toLowerCase())).slice(0, 40)
      : [...short.filter((_, at) => at % others.length === index), ...tiny];
    if (key === "-" || key === "/") {
      // Few words have them, and none is made up.
      extra.push(...words.filter((word) => word.includes(key)));
      return;
    }
    // Beside a new letter, a full stop after every word would hide it.
    const some = letters.length > 0 && !drill ? mine.slice(0, Math.max(6, pool.main.length)) : mine;
    extra.push(
      ...some.map((word, at) =>
        dressed(word, key, some[(at + 1) % some.length] ?? word, reader.language),
      ),
    );
  });
  return {
    main: [...new Set([...(letters.length > 0 ? pool.main : []), ...extra])].filter((word) =>
      madeOf(word, allowed),
    ),
    rest: words.slice(0, MANY),
  };
}

/**
 * Words with the movement of a unit that has no new keys: the ones with its groups. Where the words
 * have none of them, `asdf` wants words of one hand, and `fj` words in which the hands take turns.
 */
async function movingWords(reader: Reader): Promise<Pool> {
  const { drill = [] } = reader.unit;
  const words = await vocabulary(reader);
  const handOf = handsOn(reader.layout);
  const long = (test: (word: string) => boolean) =>
    split(words, (word) => word.length > 2 && test(word));
  const same = long((word) => hasAny(word, drill));
  const fits = drill.every((group) => oneHanded(group, handOf)) ? oneHanded : inTurns;
  // With every letter known "slow" has the `sl` of `fj dk sl`, and says nothing of the rest of it.
  const met = drill.filter((group) => hasAny(same.main.join(" "), [group]));
  const enough = same.main.length >= SOME && met.length > drill.length / 2;
  const { main, rest } = enough ? same : long((word) => fits(word, handOf));
  return { main: main.slice(0, MANY), rest: rest.slice(0, MANY) };
}

/** Groups with some pairs, or one key, among the letters where the fingers rest: `fdkfd`, `as;`. */
export function groupsWith(
  what: readonly string[],
  { allowed, layout }: Pick<Reader, "allowed" | "layout">,
  dice: Dice,
): string[] {
  const handOf = handsOn(layout);
  const letters = resting(layout, Array.from(allowed).filter(isLetter));
  const old = letters.filter((letter) => !what.includes(letter));
  const groups = what.every((one) => isLetter(one.charAt(0)))
    ? blend(dice, what, old, (one) => handOf(one.charAt(0)))
    : placed(dice, what, old);
  return [...new Set(Array.from({ length: SOME * what.length }, () => groups.next().value ?? ""))];
}

/** The single words of a unit, whatever its source: for the stops that need words. */
export async function wordPool(reader: Reader, dice: Dice): Promise<Pool> {
  const { unit, allowed, slow } = reader;
  const [kind = "", ...rest] = (unit.source ?? "").split(":");
  const detail = rest.join(":");
  if (kind === "words")
    return detail === "early"
      ? newWords(reader, dice)
      : remember(allowed, `${reader.language} ${detail}`, () => wordsOf(reader, detail));
  if (kind === "own") {
    const words = split((await vocabulary(reader)).slice(0, 2000), slowIn(slow));
    // The groups of the first units leave pairs slow that hardly any word has, such as `fd`.
    const rare = slow.filter(
      (pair) =>
        Array.from(pair).every(isLetter) &&
        words.main.filter((word) => word.includes(pair)).length < 3,
    );
    return { ...words, main: [...words.main, ...groupsWith(rare, reader, dice)] };
  }
  // Sentences with some marks, in a unit that teaches none: its single words have them too.
  if (kind === "marks" && unit.keys.length === 0)
    return newWords({ ...reader, unit: { ...unit, keys: Array.from(detail) } }, dice);
  if (kind === "given")
    return {
      main: detail.split("-").filter((word) => madeOf(word, allowed)),
      rest: (await vocabulary(reader)).slice(0, MANY),
    };
  if (kind === "digits") {
    // As one word, `8 €` is written `8€`: the sign alone would be left out.
    const numbers = (await numberPhrases(reader, detail, dice)).flatMap((phrase) =>
      phrase.replace(/(\d) €/u, "$1€").split(" "),
    );
    const main = new Set(numbers.filter((word) => /\d/u.test(word)).map((word) => trimmed(word)));
    return { main: [...main], rest: (await vocabulary(reader)).slice(0, MANY) };
  }
  if (kind === "file") {
    const { records } = await recordsAt(detail);
    const lines = records.flatMap((record) => record.lines);
    const text = lines.join(" ");
    // Nobody who came for code wants the words of the dictionary.
    if (isCode(unit))
      return { main: piecesOf(text).filter((one) => madeOf(one, allowed)), rest: [] };
    // Out of its sentence, a word with a capital has to be a name.
    const names = lines.flatMap(insideOf).filter((word) => /^\p{Lu}\p{Ll}/u.test(word));
    const small = text.matchAll(
      /(?<![\p{L}\p{N}'@./_-])\p{Ll}[\p{Ll}']*\p{Ll}(?![\p{L}\p{N}'@/_]|\.\p{L})/gu,
    );
    const words = [...Array.from(small, ([word]) => word), ...names];
    const main = [...new Set(words)].filter((word) => word.length < 13 && madeOf(word, allowed));
    return { main, rest: (await vocabulary(reader)).slice(0, MANY) };
  }
  if (unit.drill && !isCode(unit)) {
    const moving = await movingWords(reader);
    if (moving.main.length >= SOME) return moving;
  }
  return newWords(reader, dice);
}

export const isCode = ({ source }: Unit): boolean => source?.startsWith("file:code/") ?? false;

/** Code as it is read: `(draft)`, `===`, `[row`, and the names inside what is longer. */
const piecesOf = (code: string): string[] =>
  [...new Set([...code.split(/\s+/u), ...(code.match(/\p{L}[\p{L}\p{N}_]+/gu) ?? [])])].filter(
    ({ length }) => length > 1 && length < 13,
  );

const trimmed = (word: string) => word.replace(/[,;:.]$/u, "");
const slowIn = (slow: readonly string[]) => (text: string) =>
  slow.length === 0 || hasAny(text, slow);

/* Sentences */

const cut = new Map<string, readonly string[]>();

/** The words of a sentence, without its marks. */
function wordsIn(sentence: string): readonly string[] {
  let words = cut.get(sentence);
  if (!words) {
    words = sentence.match(/[\p{L}\p{N}']+/gu) ?? [];
    cut.set(sentence, words);
  }
  return words;
}

type Eyes = Pick<Reader, "language" | "allowed" | "keyboard" | "hidden">;

/** Sentences of some kinds, as this person can type them. */
export const sentencesFor = (eyes: Eyes, kinds: readonly string[] = []) =>
  remember(eyes.allowed, `${eyes.language} ${kinds.join()} ${[...eyes.hidden].join()}`, () =>
    fittedSentences(eyes, kinds),
  );

async function fittedSentences(
  { language, allowed, keyboard, hidden }: Eyes,
  kinds: readonly string[],
): Promise<readonly string[]> {
  const sentences = await loadSentences(language, kinds);
  // The list of words says which first word is a name, and is needed only without capitals.
  const words = new Set(
    kinds.length === 1 && kinds[0] === "early"
      ? []
      : (await dictionary(language)).map((word) => spelt(word, language, keyboard)),
  );
  // An order that is always the same, and has nothing to do with the one of the files.
  const deck = sentences
    .map(({ text }) => ({ text, code: codeOf(text) }))
    .toSorted((a, b) => (a.code < b.code ? -1 : 1));
  return deck.flatMap(({ text, code }) => {
    if (hidden.has(code)) return [];
    const fit = fitted(spelt(text, language, keyboard), allowed, words);
    // "Try, try again" is fine; the same word twice with only a space between looks like a mistake.
    return fit && !/(?:^| )(\S+) \1(?: |$)/u.test(fit) ? [fit] : [];
  });
}

/** The sentences of a unit. Empty lists when nothing can be read yet. */
export async function sentencePool(reader: Reader, dice: Dice): Promise<Pool> {
  const { unit, slow } = reader;
  const [kind = "", ...rest] = (unit.source ?? "").split(":");
  const detail = rest.join(":");
  if (kind === "sentences") {
    const main =
      detail === "early"
        ? await earlySentences(reader)
        : await sentencesFor(reader, detail === "all" ? [] : detail.split(","));
    return detail === "early" ? split(main, (text) => newIn(unit, text)) : { main, rest: [] };
  }
  if (kind === "marks") return marked(reader, Array.from(detail));
  if (kind === "digits") {
    const all = await numberPhrases(reader, detail, dice);
    const signed = split(all, (phrase) => hasAny(phrase, unit.keys));
    // A sign such as `/` or `%` stands in few phrases: it has to be in half of them at least.
    // They come in turns, so that a text does not say the same thing with other numbers.
    const main =
      signed.main.length < 4
        ? all
        : signed.main.flatMap((phrase, at) => [phrase].concat(signed.rest[at] ?? []));
    return { main, rest: [] };
  }
  if (kind === "own") {
    const all = await sentencesFor(reader);
    if (slow.length === 0) return { main: all, rest: [] };
    const dense = ranked(all, densityOf(slow));
    return { main: dense.slice(0, 120), rest: dense.slice(120) };
  }
  if (kind === "given") {
    // A sentence for each word in turn, so that a short text has all of them.
    const all = await everySentence(reader);
    const each = detail
      .split("-")
      .map((word) => all.filter((text) => wordsIn(text.toLowerCase()).includes(word)));
    const longest = Math.max(...each.map(({ length }) => length));
    const turns = Array.from({ length: longest }, (_, at) =>
      each.flatMap((some) => some[at] ?? []),
    );
    return { main: [...new Set(turns.flat())], rest: [] };
  }
  if (kind === "words" && detail !== "early") {
    const { main } = await wordPool(reader, dice);
    const wanted = new Set(main);
    const least = /^\d/u.test(detail) ? 3 : 1;
    return split(await everySentence(reader), (text) => {
      let found = 0;
      for (const word of wordsIn(text)) if (wanted.has(word) && ++found >= least) return true;
      return false;
    });
  }
  return split(await everySentence(reader), (text) => newIn(unit, text));
}

const newIn = (unit: Unit, text: string) => unit.keys.length === 0 || hasAny(text, unit.keys);

/** The easiest sentences. Their file has no full stops: they get one as soon as it is known. */
const earlySentences = (reader: Reader) =>
  remember(reader.allowed, `${reader.language} closed ${[...reader.hidden].join()}`, async () => {
    const { allowed } = reader;
    const all = await sentencesFor(reader, ["early"]);
    // The few letters of the first row make "la saga da gala fa la gag": good until there is better.
    const rich = all.filter((text) => new Set(text.replaceAll(/\P{L}/gu, "")).size > 7);
    const early = rich.length >= FEW ? rich : all;
    if (!allowed.has(".")) return early;
    return early.map((text) => {
      const first = capital(text.charAt(0));
      return `${allowed.has(first) ? first + text.slice(1) : text}${/[.!?]$/u.test(text) ? "" : "."}`;
    });
  });

/** The early sentences as long as they are enough, then all the others. */
async function everySentence(reader: Reader): Promise<readonly string[]> {
  // The first lesson downloads nothing that it cannot use.
  if ((await vocabulary(reader)).length === 0) return [];
  const early = await earlySentences(reader);
  const letters = reader.unit.keys.filter(isLetter);
  const mine = early.filter((text) => letters.length > 0 && hasAny(text, letters));
  // The others are written with the whole alphabet: two rows are not enough for them.
  if (reader.allowed.size <= TWO_ROWS || mine.length >= FEW) return early;
  const all = await sentencesFor(reader);
  return all.length >= FEW * 3 ? all : [...early, ...all];
}

/** Says how many letters of a text, out of all of them, belong to these characters and groups. */
export function densityOf(parts: readonly string[]): (text: string) => number {
  const single = new Set(parts.filter((part) => part.length === 1));
  const groups = parts.filter((part) => part.length > 1);
  return (text) => {
    let found = 0;
    for (const character of text) if (single.has(character)) found++;
    for (const group of groups)
      for (let at = text.indexOf(group); at >= 0; at = text.indexOf(group, at + 1))
        found += group.length;
    return found / text.length;
  };
}

/** Those with the highest number first. */
export function ranked(items: readonly string[], weight: (item: string) => number): string[] {
  const weights = new Map(items.map((item) => [item, weight(item)]));
  return items.toSorted((a, b) => (weights.get(b) ?? 0) - (weights.get(a) ?? 0));
}

/** Sentences rich in some marks. Rare marks are put where every language allows them. */
async function marked(reader: Reader, marks: readonly string[]): Promise<Pool> {
  const { allowed, language } = reader;
  const all = await sentencesFor(reader);
  const { main: some, rest: others } = split(all, (text) => hasAny(text, marks));
  const pool = {
    main: ranked(some, densityOf(marks)).slice(0, Math.max(150, some.length / 2)),
    rest: others,
  };
  const words = new Set(await dictionary(language));
  // Each sentence has one place only, or a text would soon say it twice.
  const taken = new Set(pool.main);
  const short = all.filter(
    (text) => text.length < 40 && /^[^"]*[\p{L}\d]\.$/u.test(text) && !taken.has(text),
  );
  const extra = marks.flatMap((mark, index) => {
    if (pool.main.filter((text) => text.includes(mark)).length >= 40) return [];
    const pairs = mark === ";" || mark === "-";
    const mine = short.filter((_, at) => at % marks.length === index).slice(0, pairs ? 120 : 60);
    return mine.flatMap((text, at) => {
      const bare = text.slice(0, -1);
      const next = pairs && at % 2 === 0 ? (mine[at + 1] ?? "") : "";
      const follows = fitted(next, new Set(Array.from(next.toLowerCase())), words);
      let made = "";
      if (mark === "!") made = `${bare}${gapBefore(mark, language)}!`;
      if (mark === '"') made = `"${text}"`;
      if (mark === "(" || mark === ")") made = `(${text})`;
      if (follows)
        made = `${bare}${mark === ";" ? gapBefore(mark, language) : " "}${mark} ${follows}`;
      if (!made) return [];
      taken.add(text).add(next);
      return [made];
    });
  });
  const main = [...pool.main, ...extra.filter((text) => madeOf(text, allowed))];
  return { main, rest: pool.rest.filter((text) => !taken.has(text)) };
}

/* Numbers */

const PLACE = /\{(\d+)-(\d+)\}/gu;

/**
 * Phrases with numbers made only of digits already known, most with one of the new ones. `what` is
 * `dates`, `prices`, or the digits themselves.
 */
export async function numberPhrases(
  { language, allowed, keyboard }: Pick<Reader, "language" | "allowed" | "keyboard">,
  what: string,
  dice: Dice,
): Promise<readonly string[]> {
  if (!hasPart(`languages/${language}/numbers`)) return bareNumbers(what, allowed, dice);
  const digits = Array.from("0123456789").filter((digit) => allowed.has(digit));
  const wanted = new Set(what.replaceAll(/\D/gu, ""));
  const forms = (await loadNumbers(language)).flatMap((line) => {
    const [kind, written = ""] = line.split("\t");
    const form = spelt(written, language, keyboard);
    const fits = madeOf(form.replaceAll(PLACE, ""), allowed);
    return fits && (wanted.size > 0 || kind === what || what === "all") ? [form] : [];
  });
  const found = new Set<string>();
  for (let round = 0; round < 8; round++) {
    for (const form of shuffled(dice, forms)) {
      let possible = true;
      const phrase = form.replaceAll(PLACE, (_, from: string, to: string) => {
        const number = numberIn(from, to, digits, wanted, dice);
        possible &&= number !== undefined;
        return number ?? "";
      });
      if (possible && (wanted.size === 0 || hasAny(phrase, [...wanted]))) found.add(phrase);
    }
  }
  const comma = allowed.has(",") ? "," : "";
  return found.size > 0
    ? Array.from(found, (phrase) => phrase + comma)
    : bareNumbers(what, allowed, dice);
}

/** For a language without phrases, or before its first letters. */
export function bareNumbers(what: string, allowed: ReadonlySet<string>, dice: Dice): string[] {
  const all = Array.from("0123456789").filter((digit) => allowed.has(digit));
  const some = Array.from(what).filter((digit) => all.includes(digit));
  if (all.length === 0) return [];
  const digit = () => pick(dice, dice() < 0.6 && some.length > 0 ? some : all) ?? "";
  return Array.from({ length: 200 }, (_, index) =>
    Array.from({ length: 2 + (index % 4) }, digit).join(""),
  );
}

/** A number between two others, with as many digits as the first one at least: `{00-59}`. */
function numberIn(
  from: string,
  to: string,
  digits: readonly string[],
  wanted: ReadonlySet<string>,
  dice: Dice,
): string | undefined {
  const least = Number(from);
  const room = Number(to) - least + 1;
  let fits: string | undefined;
  // Trying is quicker than writing down every number of a long range.
  for (let turn = 0; turn < 60; turn++) {
    const number = String(least + Math.floor(dice() * room)).padStart(from.length, "0");
    if (!Array.from(number).every((digit) => digits.includes(digit))) continue;
    fits = number;
    if (wanted.size === 0 || Array.from(number).some((digit) => wanted.has(digit))) break;
  }
  return fits;
}

/* Files */

export interface Shelf {
  readonly records: readonly TextRecord[];
  /** Lines are typed as they are, and end with a line feed. */
  readonly code: boolean;
  /** What a line is for, when the file says it. */
  readonly notes: ReadonlyMap<string, Names>;
}

/** A record without what the administrators have hidden. */
export const shownOf = (record: TextRecord, hidden: ReadonlySet<string>): TextRecord => ({
  ...record,
  lines: hideableIn(record)
    .filter((piece) => !hidden.has(codeOf(piece)))
    .flatMap((piece) => piece.split("\n")),
});

/** The records of a source such as `code/rust.txt#1-15`. */
export async function recordsAt(address: string): Promise<Shelf> {
  const [path = "", range] = address.split("#");
  const text = await loadText(path.replace(/\.\w+$/u, ""));
  const [from = 1, to = Number.POSITIVE_INFINITY] = range?.split("-").map(Number) ?? [];
  if (path.endsWith(".tsv")) {
    // The first row says in which languages of the interface the others explain their command.
    const [[, ...locales] = [], ...all] = text.split("\n").map((row) => row.split("\t"));
    const rows = all.slice(from - 1, to);
    const inEach = (notes: readonly string[]) =>
      Object.fromEntries(locales.map((locale, index) => [locale, notes[index] ?? ""]));
    return {
      records: rows.map(([command = ""]) => ({ title: "", lines: [command] })),
      code: true,
      notes: new Map(rows.map(([command = "", ...notes]) => [command, inEach(notes)])),
    };
  }
  return {
    records: recordsOf(text).slice(from - 1, to),
    code: path.startsWith("code/"),
    notes: new Map(),
  };
}
