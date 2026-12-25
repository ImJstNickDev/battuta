/** Makes the text of a stop. The same request always gives the same text. */
import { due as dues, streak } from "../../../shared/params.json";
import {
  averageOf,
  eachFormOnce,
  FEWEST,
  FOR_A_PAIR,
  isNumbers,
  type Kitchen,
  reserved,
  sentencesOutOf,
  slowFirst,
  slowShare,
  standsAlone,
  startingIn,
  wordsOutOf,
} from "./choose";
import { blend, fingersOn, handsOn, movementsIn, placed, rhythm, scramble } from "./groups";
import { chordsFor, REST } from "./layouts";
import { compose, type Item, LINE, LONGEST_TEXT, roomFor, SHORTEST_TEXT, wrap } from "./lines";
import {
  densityOf,
  FEW,
  hasAny,
  isCode,
  isLetter,
  newWords,
  numberPhrases,
  ranked,
  remember,
  sentencePool,
  sentencesFor,
  vocabulary,
  wordPool,
} from "./pools";
import { braid, chain, type Dice, diceOf, forever, once, shuffled } from "./random";
import { lettersOf } from "./records";
import { Seen } from "./seen";
import { madeOf, typable } from "./typable";
import type { Course, Layout, Stop, StopKind, Text, Unit } from "./types";
import { fromFile, isFile } from "./whole";

export interface TextRequest {
  readonly course: Course;
  readonly unit: Unit;
  readonly stop: Stop;
  readonly layout: Layout;
  /** Letters a minute, as a rule: with the minutes of the stop it gives the length of the text. */
  readonly usual: number;
  /** How many times this stop has been typed already: each time gives another text. */
  readonly seed: number;
  /** Codes of the sentences that the administrators do not want to see. */
  readonly hidden: ReadonlySet<string>;
  /** Pairs of letters that take this person longer than the others, the worst first. */
  readonly slow: readonly string[];
  /** Characters to measure again, because they were not typed for long: the longest first. */
  readonly due?: readonly string[];
  /** What they have typed already, to begin with what is new. */
  readonly seen?: Seen;
}

/** Gives the items of a text for each attempt, or a text that is ready. */
type Recipe = (dice: Dice) => Generator<Item>;

const READ: ReadonlySet<StopKind> = new Set(["sentences", "text"]);
const WORDS: ReadonlySet<StopKind> = new Set(["words"]);
/** Where something from before can come back: not among new keys, and not in what can be missed. */
const OPEN: ReadonlySet<StopKind> = new Set(["words", "sentences", "text", "review"]);

/** Attempts with other dice before simpler groups take the place of what cannot be put in lines. */
const ATTEMPTS = 12;
/** Kinds in which the hands may show the new keys at once. */
const SHOWN: ReadonlySet<StopKind> = new Set(["keys", "mix", "combos", "words", "beat", "rain"]);

export async function textFor(request: TextRequest): Promise<Text> {
  const kitchen = kitchenFor(request);
  const { stop, unit } = kitchen;
  const fresh = SHOWN.has(stop.kind) ? unit.keys.join("") : "";
  if (stop.kind === "rain" || stop.kind === "echo") {
    const lines = await loneWords(kitchen);
    return { lines, glue: stop.kind === "rain" ? "" : " ", fresh };
  }
  const past = stop.kind === "review" ? beforeThis(kitchen) : undefined;
  // In a branch of code, what comes from before is code.
  const written = await fromFile(
    past ? { ...past, stop: { ...past.stop, kind: "text" } } : kitchen,
  );
  if (written) return { ...written, fresh };
  const recipe = stop.kind === "review" ? undefined : await recipeFor(kitchen);
  const beginningWith = (items: readonly Item[]) =>
    recipe ? cook(kitchen, after(items, recipe)) : review(kitchen, items);
  const lines = await beginningWith([]);
  const { back, items } = await comingBack(kitchen, lines, request.due ?? []);
  if (back.length === 0) return { lines, glue: " ", fresh };
  const longer = await beginningWith(items);
  // Half of a short review has no room for three of them.
  const text = longer.join(" ").toLowerCase();
  return { lines: longer, glue: " ", fresh, back: back.filter((key) => text.includes(key)) };
}

const after =
  (items: readonly Item[], recipe: Recipe): Recipe =>
  (dice) =>
    chain(items, recipe(dice));

/** Words to begin with, for what was not typed for long and is not in the text by itself. */
async function comingBack(
  kitchen: Kitchen,
  lines: readonly string[],
  due: readonly string[],
): Promise<{ readonly back: readonly string[]; readonly items: readonly Item[] }> {
  const { stop, unit, seed, letters, allowed } = kitchen;
  const text = lines.join(" ").toLowerCase();
  const missing = due.filter((key) => allowed.has(key) && !text.includes(key));
  // One line of a short text would be most of it.
  if (missing.length === 0 || !OPEN.has(stop.kind) || isCode(unit) || letters < 2 * LINE.longest)
    return { back: [], items: [] };
  const dice = diceOf(`${stop.id} ${seed} back`);
  const [all, ...told] = await Promise.all([
    vocabulary(kitchen),
    sentencesFor(kitchen),
    // Only a price has a `€`.
    numberPhrases(kitchen, "all", dice),
  ]);
  const back: string[] = [];
  const lists: string[][] = [];
  const whole: string[] = [];
  for (const key of missing) {
    if (back.length === dues.keys) break;
    const real = all.filter((word) => word.length > 2 && word.includes(key)).slice(0, 60);
    // A digit is not in a word, and a mark only in a sentence.
    const some = /\d/u.test(key)
      ? Array.from(
          { length: 6 },
          () => key + scramble(dice, digitsIn(allowed), 1 + (dice() > 0.5 ? 1 : 0)),
        )
      : shuffled(dice, real);
    const having = told
      .map((texts) => texts.filter((one) => one.includes(key) && standsAlone(one)))
      .find(({ length }) => length > 0);
    const short = ranked(having ?? [], ({ length }) => -length).slice(0, 12);
    if (some.length > 0) lists.push(some);
    else if (short.length > 0) whole.push(shuffled(dice, short)[0] ?? "");
    else lists.push(groupsWith(dice, key, kitchen));
    back.push(key);
  }
  const line: string[] = [];
  const size = () => line.join(" ").length;
  for (let turn = 0; lists.length > 0 && turn < 12 && size() < LINE.shortest; turn++)
    for (const list of lists) {
      const word = list[turn % list.length];
      if (word && !line.includes(word) && size() + word.length < LINE.longest) line.push(word);
    }
  return { back, items: [...(line.length > 0 ? [line.join(" ")] : []), ...whole] };
}

/** For a key of the home row that no word has for weeks, such as `;` or `j`: as when it was new. */
function groupsWith(dice: Dice, key: string, { alphabet, handOf }: Kitchen): string[] {
  const others = alphabet.filter((letter) => letter !== key);
  const groups = isLetter(key) ? blend(dice, [key], others, handOf) : placed(dice, [key], others);
  return Array.from({ length: 6 }, () => groups.next().value ?? "");
}

const digitsIn = (allowed: ReadonlySet<string>) =>
  Array.from(allowed).filter((key) => /\d/u.test(key));

function kitchenFor(request: TextRequest): Kitchen {
  const { course, unit, stop, layout, usual, seed, hidden, slow, seen = new Seen() } = request;
  const keyboard = typable(layout);
  const allowed = common(unit.known, keyboard);
  const fingerOn = fingersOn(layout);
  const keys = unit.keys.filter((key) => key !== " " && allowed.has(key));
  return {
    language: course.language,
    course,
    unit: { ...unit, keys },
    stop,
    seen,
    layout,
    allowed,
    keyboard,
    hidden,
    slow: slow.filter((pair) => madeOf(pair, allowed)),
    seed,
    letters: Math.min(Math.max(usual * stop.minutes, FEWEST), LONGEST_TEXT),
    fingerOn,
    handOf: handsOn(layout),
    alphabet: Array.from(allowed).filter(isLetter),
  };
}

const shared = new WeakMap<ReadonlySet<string>, WeakMap<ReadonlySet<string>, Set<string>>>();

/** What is in both sets, and the space. The same two always give the same set: pools remember it. */
function common(known: ReadonlySet<string>, keyboard: ReadonlySet<string>): ReadonlySet<string> {
  const mine = shared.get(known) ?? new WeakMap<ReadonlySet<string>, Set<string>>();
  shared.set(known, mine);
  const both = mine.get(keyboard) ?? new Set([" ", ...known].filter((key) => keyboard.has(key)));
  mine.set(keyboard, both);
  return both;
}

/** Puts the items of a recipe in lines, with other dice until it comes out. */
function cook({ stop, unit, seed, letters, handOf, alphabet }: Kitchen, recipe: Recipe): string[] {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const lines = compose(recipe(diceOf(`${stop.id} ${stop.kind} ${seed} ${attempt}`)), letters);
    if (lines) return lines;
  }
  const dice = diceOf(`${stop.id} ${stop.kind} ${seed}`);
  const keys = unit.keys.length > 0 ? unit.keys : alphabet;
  const groups = braid(
    dice,
    [1, rhythm(dice, keys, handOf)],
    [
      1,
      forever(
        dice,
        Array.from({ length: 80 }, (_, at) => scramble(dice, keys, 2 + (at % 4))),
      ),
    ],
  );
  // Only an empty set of characters gets as far as this without lines.
  return (
    compose(groups, letters) ??
    wrap(Array.from({ length: 20 }, () => groups.next().value ?? "")).lines
  );
}

/* What each stop is made of */

function recipeFor(kitchen: Kitchen): Promise<Recipe> {
  const { stop, unit } = kitchen;
  const kind = unit.source?.split(":")[0];
  switch (stop.kind) {
    case "keys":
      return keysOnly(kitchen);
    case "mix":
      return mixed(kitchen);
    case "combos":
      return combos(kitchen);
    case "beat":
      return beat(kitchen);
    case "sprint":
      return sprint(kitchen);
    case "hard":
      return hard(kitchen);
    case "challenge":
      return kind === "words" || unit.kind === "drill" ? words(kitchen) : sentences(kitchen);
    case "words":
      return words(kitchen);
    case "sentences":
    case "text":
      return sentences(kitchen);
    default:
      return words(kitchen);
  }
}

async function keysOnly(kitchen: Kitchen): Promise<Recipe> {
  const { unit, alphabet, allowed, layout, handOf, fingerOn } = kitchen;
  if (unit.keys.length === 0) return combos(kitchen);
  if (!isCode(unit)) {
    // One finger alone, for two minutes, gets tired and learns no way: `è` goes among letters.
    const apart = new Set(unit.keys.map(fingerOn)).size > 1;
    if (unit.keys.some((key) => /[\p{L}\d]/u.test(key)))
      return (dice) =>
        apart
          ? rhythm(dice, unit.keys, handOf)
          : blend(dice, unit.keys, older(kitchen).slice(0, 10), handOf);
    // Marks alone would do the same to a little finger.
    const digits = Array.from("0123456789").filter((digit) => allowed.has(digit));
    const resting = alphabet.filter((letter) =>
      REST.includes(chordsFor(layout, letter).at(-1)?.code ?? ""),
    );
    const old = isNumbers(unit) && digits.length > 0 ? digits : resting;
    return (dice) => placed(dice, unit.keys, old);
  }
  const groups = await signs(kitchen);
  return function* (dice) {
    for (const group of forever(dice, groups)) yield* group;
  };
}

/**
 * Signs as somebody meets them: `{} {}{} {}`, `===`, and those of no group in the shortest pieces
 * that have them, `body:`.
 */
async function signs(kitchen: Kitchen): Promise<Item[][]> {
  const { unit, allowed } = kitchen;
  const drill = (unit.drill ?? []).filter((group) => group.length > 1 && madeOf(group, allowed));
  const { main } = await wordPool(kitchen, diceOf(unit.id));
  const pieces = main.filter((piece) => !/\d/u.test(piece)).toSorted((a, b) => a.length - b.length);
  const others = unit.keys
    .filter((key) => !drill.join("").includes(key))
    .flatMap((key) => {
      const real = pieces.filter((piece) => piece.includes(key)).slice(0, 2);
      // Two single quotes look like a double one.
      return real.length > 0 ? real : [/['"`]/u.test(key) ? `${key}a${key}` : key.repeat(2)];
    });
  return [
    ...drill.map((group) =>
      /^(.)(?!\1).$/u.test(group) ? [group, group + group, group] : [group],
    ),
    ...[...new Set(others)].map((piece) => [piece]),
  ];
}

/** The keys known before the ones of the unit, as letters. */
const older = ({ unit, alphabet }: Kitchen) => alphabet.filter((key) => !unit.keys.includes(key));

/** With fewer words than this, a text of three minutes says them all twice. */
const ENOUGH = 24;

/** Real words with the new keys, chosen so that one letter in four at least is new. */
async function mixed(kitchen: Kitchen): Promise<Recipe> {
  const { unit, handOf, stop } = kitchen;
  if (unit.keys.length === 0) return words(kitchen);
  const some = diceOf(stop.id);
  // Numbers have their own words: `47`, `12/8`, `30%`.
  const pool = unit.source?.startsWith("digits:")
    ? await wordPool(kitchen, some)
    : await newWords(kitchen, some, true);
  const main = pool.main.filter((word) => hasAny(word, unit.keys));
  const real = reserved(kitchen, main, 60);
  // Every word has a mark already: choosing the shortest would give `tè! me? lì!` for three minutes.
  if (!isCode(unit) && real.length >= FEW && !unit.keys.some((key) => /[\p{L}\d]/u.test(key)))
    return (dice) => wordsOutOf(dice, slowFirst(kitchen, shuffled(dice, real)), true);
  const density = densityOf(unit.keys);
  // The densest words, but never so few that the same ones come back in every line.
  const enough = Math.ceil(ENOUGH / unit.keys.length);
  const thick = (having: readonly string[]) => {
    // Long pieces of code hide a sign: groups made of the signs do better.
    const all = isCode(unit) ? having.filter((piece) => density(piece) >= 1 / 5) : having;
    const third = all.filter((word) => density(word) >= 1 / 3);
    return third.length >= enough ? third : ranked(all, density).slice(0, enough);
  };
  // Each key has its turn, or "x." would be nothing but full stops.
  const each = unit.keys.map((key) => thick(main.filter((word) => word.includes(key))));
  const dense = [...new Set(each.flat())];
  const turns = (dice: Dice) =>
    braid(dice, ...each.map((mine) => [Math.min(mine.length, 8), forever(dice, mine)] as const));
  return (dice) => {
    const groups = blend(dice, unit.keys, older(kitchen), handOf);
    if (real.length < 3) return groups;
    return steady(
      unit.keys,
      wordsOutOf(dice, slowFirst(kitchen, real)),
      dense.length < 3
        ? groups
        : braid(dice, [dense.length, turns(dice)], [Math.max(0, 6 - dense.length), groups]),
    );
  };
}

/** Takes from the first list as long as enough letters are new, else from the second. */
function* steady(
  keys: readonly string[],
  items: Iterator<Item>,
  dense: Iterator<Item>,
): Generator<Item> {
  let letters = 0;
  let fresh = 0;
  while (true) {
    const next = (fresh < letters * 0.29 ? dense : items).next();
    if (next.done) return;
    letters += next.value.length;
    for (const letter of next.value) if (keys.includes(letter)) fresh++;
    yield next.value;
  }
}

async function combos(kitchen: Kitchen): Promise<Recipe> {
  const { language, unit, alphabet, allowed, handOf, fingerOn } = kitchen;
  if (unit.drill && unit.drill.length > 0) {
    const drill = unit.drill.filter((group) => madeOf(group, allowed));
    // Two groups alone would make the same line again and again.
    const groups = new Set(
      drill.length > 5
        ? drill
        : [...drill, ...drill.map((one) => Array.from(one).toReversed().join(""))],
    );
    const { main, rest } = await wordPool(kitchen, diceOf(unit.id));
    const some = reserved(kitchen, main.length > 0 ? main : rest, 40);
    // Four groups that no word has are soon learnt.
    const share = isCode(unit) ? 0.45 : Math.min(0.45, 0.2 + groups.size / 40);
    return (dice) =>
      braid(dice, [share, forever(dice, [...groups])], [1 - share, forever(dice, some)]);
  }
  const all = isCode(unit) ? [] : await vocabulary(kitchen, unit.keys);
  const movements = await remember(allowed, `movements ${language}`, () =>
    Promise.resolve(movementsIn(all.slice(0, 600), fingerOn).slice(0, 60)),
  );
  const real = all.slice(0, 1000).filter((word) => word.length > 2 && hasAny(word, movements));
  if (movements.length < 6 || real.length < 6)
    return (dice) => rhythm(dice, alphabet.length > 0 ? alphabet : unit.keys, handOf);
  return (dice) => braid(dice, [0.35, forever(dice, movements)], [0.65, forever(dice, real)]);
}

/** Groups all of the same length: real words, as soon as there are enough of them. */
async function beat(kitchen: Kitchen): Promise<Recipe> {
  const { unit, stop, seed, alphabet, handOf } = kitchen;
  const pool = await wordPool(kitchen, diceOf(stop.id));
  // A unit about long words has none that is short.
  const short = [...pool.main, ...pool.rest].some(({ length }) => length < 6);
  const lengths = (short ? [3, 4, 5] : [6, 7]).flatMap((length) => {
    const ofLength = (from: readonly string[]) =>
      from.filter((word) => word.length === length).slice(0, 150);
    const [main, rest] = [ofLength(pool.main), ofLength(pool.rest)];
    return main.length + rest.length >= 6 ? [{ main, rest }] : [];
  });
  // Units and stops one after the other have other lengths, or they would have the same words.
  const turn = unit.number + unit.stops.findIndex(({ id }) => id === stop.id) + seed;
  // What the unit is about comes first, where there is enough of it.
  const about = lengths.filter(({ main }) => main.length >= 12);
  const from = about.length > 0 ? about : lengths;
  const sized = from[turn % Math.max(from.length, 1)];
  if (sized) {
    const share = Math.min(0.65, sized.main.length / 12);
    return (dice) =>
      braid(dice, [share, forever(dice, sized.main)], [1 - share, forever(dice, sized.rest)]);
  }
  const size = 3 + (turn % 2);
  const keys = unit.keys.length > 0 ? unit.keys : alphabet;
  return (dice) => {
    const groups = Array.from({ length: 200 }, () => scramble(dice, keys, size));
    return braid(dice, [2, rhythm(dice, keys, handOf, size)], [1, forever(dice, groups)]);
  };
}

/** Short words that everybody has typed a hundred times. */
async function sprint(kitchen: Kitchen): Promise<Recipe> {
  const known = isCode(kitchen.unit)
    ? (await wordPool(kitchen, diceOf(kitchen.unit.id))).main
    : await vocabulary(kitchen);
  const easy = known.filter((word) => word.length < 7).slice(0, 200);
  if (easy.length < 6) return groupsOf(kitchen);
  return (dice) => wordsOutOf(dice, slowFirst(kitchen, easy));
}

/** An earlier unit, without the keys of this one. Nothing before the first. */
function beforeThis(kitchen: Kitchen): Kitchen | undefined {
  const { course, unit, stop, seed } = kitchen;
  // A review that no recipe has, because something went wrong here: it is about this unit.
  if (!unit.stops.some(({ id }) => id === stop.id)) return isFile(unit) ? kitchen : undefined;
  const branch = course.branches.find(({ id }) => id === unit.group)?.units ?? [];
  const at = branch.findIndex(({ id }) => id === unit.id);
  // The sentences of the path are no review of code.
  if (at === 0 && isCode(unit)) return kitchen;
  const list = at > 0 ? branch.slice(0, at) : course.units;
  const last = at < 0 ? list.findIndex(({ id }) => id === unit.id) : list.length;
  const before = list.slice(Math.max(0, last - 4), last);
  // Whole texts come back only where there is nothing else.
  const lessons = before.filter((one) => !isFile(one));
  const files = new Map(before.map((one) => [one.source, one]));
  const some = lessons.length > 0 ? lessons : [...files.values()];
  const earlier = some[seed % Math.max(some.length, 1)];
  return earlier && asBefore(kitchen, earlier);
}

/** How many units back the second half of a review goes. */
const LONG_AGO = 14;

/** What nothing has asked for in a long time: brackets, when the texts have none any more. */
function longAgo(kitchen: Kitchen): Kitchen | undefined {
  const { course, unit, stop } = kitchen;
  const at = course.units.findIndex(({ id }) => id === unit.id);
  const earlier = course.units[at - LONG_AGO];
  const planned = unit.stops.some(({ id }) => id === stop.id);
  return planned && earlier && !isFile(earlier) ? asBefore(kitchen, earlier) : undefined;
}

/** The kitchen of an earlier unit, without the keys of this one. */
function asBefore(kitchen: Kitchen, earlier: Unit): Kitchen {
  const { unit, stop, allowed } = kitchen;
  const old = new Set(Array.from(allowed).filter((key) => !unit.keys.includes(key)));
  return {
    ...kitchen,
    unit: { ...earlier, keys: earlier.keys.filter((key) => old.has(key)) },
    allowed: old,
    alphabet: kitchen.alphabet.filter((key) => old.has(key)),
    stop: { ...stop, id: `${earlier.id} ${stop.id}` },
  };
}

/** What is just behind, then on other lines what nobody has typed for weeks. */
async function review(kitchen: Kitchen, items: readonly Item[]): Promise<string[]> {
  const { unit, letters } = kitchen;
  const past = beforeThis(kitchen);
  const far = longAgo(kitchen);
  if (!past) {
    const recipe = await (unit.keys.length > 0 ? mixed(kitchen) : words(kitchen));
    return cook(kitchen, after(items, recipe));
  }
  if (!far || letters < 2 * SHORTEST_TEXT) return cook(past, after(items, await again(past)));
  const half = { letters: letters / 2 };
  const near = cook({ ...past, ...half }, after(items, await again({ ...past, ...half })));
  const said = near.join(" ");
  const recipe = await again({ ...far, ...half });
  const more = cook({ ...far, ...half }, function* (dice) {
    for (const item of recipe(dice)) if (!item.includes(" ") || !said.includes(item)) yield item;
  });
  return [...near, ...more];
}

/** An earlier unit, with the letters that a finger would forget. */
async function again(past: Kitchen): Promise<Recipe> {
  const slow = past.slow.slice(0, 4);
  const rare = await rareLetters(past);
  if (["sentences", "marks", "texts"].includes(past.unit.kind))
    return sentences({ ...past, slow: [...slow, ...rare] });
  const recipe = await words({ ...past, slow });
  // From every word that can be typed: the hundred most common ones have no `q` and no `z`.
  const all = await vocabulary(past);
  const forgotten = rare.flatMap((letter) =>
    all.filter((word) => word.includes(letter)).slice(0, FOR_A_PAIR),
  );
  if (forgotten.length < 3 || isCode(past.unit)) return recipe;
  return (dice) => braid(dice, [0.7, recipe(dice)], [0.3, forever(dice, [...new Set(forgotten)])]);
}

/** Letters that are fewer than one in a hundred in the most common words, such as `j` and `q`. */
async function rareLetters(kitchen: Kitchen): Promise<readonly string[]> {
  const text = (await vocabulary(kitchen)).slice(0, 1000).join("");
  return kitchen.alphabet.filter((letter) => text.split(letter).length - 1 < text.length / 100);
}

async function words(kitchen: Kitchen): Promise<Recipe> {
  const { unit, stop, letters } = kitchen;
  const { main, rest } = await wordPool(kitchen, diceOf(stop.id));
  if (main.length + rest.length < 3) return groupsOf(kitchen);
  const own = reserved(kitchen, main, 60);
  // "The 300 words that come after": all of them, before any comes back.
  const all = /^words:\d/u.test(unit.source ?? "");
  const apart = Math.ceil((0.8 * letters) / averageOf(own));
  const mine = slowFirst(
    kitchen,
    // A challenge, a jump and a review have their own order, or they would repeat the first stop.
    all
      ? startingIn(
          kitchen,
          shuffled(diceOf(WORDS.has(stop.kind) ? unit.id : `${unit.id} ${stop.id}`), own),
          apart,
          WORDS,
        )
      : own,
  );
  const others = slowFirst(kitchen, rest);
  // With few words of its own, a unit would repeat them too often.
  const share = main.length < 3 ? 0.15 : Math.min(0.8, 0.3 + main.length / 40);
  return (dice) =>
    braid(dice, [share, wordsOutOf(dice, mine, all)], [1 - share, wordsOutOf(dice, others)]);
}

async function sentences(kitchen: Kitchen): Promise<Recipe> {
  const { unit, stop, seed, letters, seen } = kitchen;
  const { main, rest } = await sentencePool(kitchen, diceOf(`${stop.id} ${seed}`));
  if (main.length + rest.length < 4) return words(kitchen);
  const apart = Math.ceil(letters / averageOf(main)) + 1;
  if (unit.source?.startsWith("given:")) {
    // They are in turn already: any other order could leave a word out.
    const at = (seed * apart) % main.length;
    const more = await words(kitchen);
    return (dice) =>
      chain([...main.slice(at), ...main.slice(0, at)].filter(standsAlone), more(dice));
  }
  const deck = reserved(kitchen, main.filter(standsAlone), 24, "sentences");
  const next = seen.freshest(startingIn(kitchen, deck, apart, READ), String);
  const mine = isNumbers(unit) ? eachFormOnce(next) : next;
  const more = await words(kitchen);
  return (dice) =>
    chain(
      sentencesOutOf(dice, kitchen, mine, apart),
      // Words with the new keys are worth more than sentences without them.
      once(dice, unit.keys.length > 0 ? [] : rest.filter(standsAlone)),
      once(dice, main.filter(standsAlone)),
      more(dice),
    );
}

/** Long, and dense with everything that the section has taught. */
async function hard(kitchen: Kitchen): Promise<Recipe> {
  const { course, unit, stop } = kitchen;
  const group = [...course.sections, ...course.branches].find(({ id }) => id === unit.group);
  const units = (group?.units ?? [unit]).filter(({ number }) => number <= unit.number);
  const difficult = [
    ...new Set(units.flatMap(({ keys, drill = [] }) => [...keys, ...drill])),
    ...kitchen.slow,
  ];
  // A few of its units each time, so that the text does not wait for the lists of all of them.
  const sources = new Map(units.map((one) => [one.source, one]));
  const some = shuffled(diceOf(`${stop.id} ${kitchen.seed}`), [...sources.values()]).slice(0, 3);
  const pools = await Promise.all(
    some.map((one) => {
      const reader = { ...kitchen, unit: { ...one, keys: one.keys, known: unit.known } };
      const dice = diceOf(`${stop.id} ${one.id} ${kitchen.seed}`);
      return Promise.all([sentencePool(reader, dice), wordPool(reader, dice)]);
    }),
  );
  const density = densityOf(difficult);
  const thick = (texts: readonly string[], least: number) => {
    const all = [...new Set(texts)];
    return ranked(all, (text) => density(text) + Math.min(text.length, 60) / 600).slice(
      0,
      Math.max(least, Math.ceil(all.length / 3)),
    );
  };
  // Phrases with numbers have no full stops: they stand among phrases of their own kind, in turns.
  const numbers = pools.map(([{ main }], at) => (isNumbers(some[at]) ? main : []));
  const phrases = (numbers[0] ?? []).flatMap((_, at) =>
    numbers.flatMap((mine) => mine.slice(at, at + 1)),
  );
  const long =
    phrases.length > 0
      ? phrases
      : thick(
          pools.flatMap(([{ main }]) => main.slice(0, 400).filter(standsAlone)),
          40,
        );
  const short = thick(
    pools.flatMap(([, { main }]) => main.filter((word) => word.length > 3).slice(0, 300)),
    60,
  );
  if (long.length + short.length < 4) return groupsOf(kitchen);
  return (dice) =>
    chain(
      sentencesOutOf(dice, kitchen, kitchen.seen.freshest(long, String), 20),
      wordsOutOf(dice, slowFirst(kitchen, short.length > 0 ? short : long)),
    );
}

/** Before the first real words. */
function groupsOf(kitchen: Kitchen): Recipe {
  const { unit, handOf, alphabet } = kitchen;
  const old = older(kitchen);
  return (dice) =>
    unit.keys.length > 0
      ? braid(
          dice,
          [2, blend(dice, unit.keys, old, handOf)],
          [1, rhythm(dice, alphabet.length > 1 ? alphabet : unit.keys, handOf)],
        )
      : rhythm(dice, alphabet, handOf);
}

/** Single words, each on its own: from short to long in the rain, in any order from memory. */
async function loneWords(kitchen: Kitchen): Promise<string[]> {
  const { stop, seed, letters, unit, alphabet } = kitchen;
  const rain = stop.kind === "rain";
  const dice = diceOf(`${stop.id} ${stop.kind} ${seed}`);
  const pool = await wordPool(kitchen, diceOf(stop.id));
  const fits = (word: string) => word.length >= (rain ? 2 : 3) && word.length <= 12;
  const main = slowFirst(kitchen, pool.main.filter(fits));
  const share = Math.min(0.75, pool.main.length / 60);
  const keys = unit.keys.length > 0 ? unit.keys : alphabet;
  const real = braid(
    dice,
    [share * slowShare(main), once(dice, main.main)],
    [share * (1 - slowShare(main)), once(dice, main.rest)],
    [1 - share, once(dice, pool.rest.filter(fits))],
  );
  const chosen = new Set<string>();
  let size = rain ? 0 : -1;
  const add = (word: string) => {
    const longer = size + word.length + (rain ? 0 : 1);
    if (chosen.has(word) || longer > LONGEST_TEXT) return;
    size = longer;
    chosen.add(word);
  };
  for (const word of real) {
    if (size >= letters) break;
    add(word);
  }
  // Better a few words than many groups that are no words: the rain begins again at its end.
  const short = (size < FEWEST || chosen.size < 8) && keys.length > 0;
  for (let at = 0; at < 600; at++) {
    if (!short || size >= letters) break;
    add(scramble(dice, keys, 3 + Math.floor(at / 60) + (at % 2)));
  }
  return rain ? [...chosen].toSorted((a, b) => a.length - b.length) : [...chosen];
}

/** The exercise that saves a streak: long, dense with the slow pairs, and always something else. */
export async function textForRepair(
  request: Omit<TextRequest, "stop">,
  minutes: number = streak.repairMinutes,
): Promise<Text> {
  const { unit, usual, seed } = request;
  const stop: Stop = { id: `${unit.id} repair`, kind: "review", minutes };
  const kitchen = kitchenFor({ ...request, stop });
  const letters = Math.min(Math.max(usual * minutes, 2 * SHORTEST_TEXT), 6000);
  const free: Kitchen = { ...kitchen, unit: { ...kitchen.unit, source: "own", keys: [] } };
  const { main, rest } = await sentencePool(free, diceOf(stop.id));
  const early = main.length < 40 ? await sentencesFor(kitchen, ["early"]) : [];
  const known = kitchen.seen.freshest(
    shuffled(diceOf(`${stop.id} ${seed}`), [...new Set([...main, ...rest, ...early])]),
    String,
  );
  const recipe = await words(free);
  const lines: string[] = [];
  // Blocks of one or two minutes: sentences, then words, then sentences again.
  const blocks = Math.max(2, Math.min(Math.round(minutes / 1.5), Math.floor(letters / 90)));
  for (let attempt = 0; attempt < 5; attempt++) {
    lines.length = 0;
    const dice = diceOf(`${stop.id} ${seed} ${attempt}`);
    const texts = sentencesOutOf(dice, kitchen, known.filter(standsAlone), 60);
    for (let block = 0; block < blocks; block++) {
      const items = block % 3 === 1 ? recipe(dice) : chain(texts, recipe(dice));
      lines.push(...(compose(items, letters / blocks, roomFor(letters / blocks)) ?? []));
    }
    if (isClean(lines) && lettersOf(lines) >= letters * 0.85) break;
  }
  if (lines.length > 1) return { lines, glue: " ", fresh: "" };
  return { lines: cook({ ...kitchen, letters }, groupsOf(kitchen)), glue: " ", fresh: "" };
}

const isClean = (lines: readonly string[]) =>
  new Set(lines).size === lines.length &&
  lines.every((line, at) => line.split(" ").at(-1) !== lines[at + 1]?.split(" ")[0]);
