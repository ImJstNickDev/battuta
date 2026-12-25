/**
 * What there is to type at a place. A part of its own, because only whoever types needs the
 * recipes of the texts.
 */
import params from "../../../shared/params.json" with { type: "json" };
import { weekOf } from "../game/calendar";
import type { Book, Bookmark, Progress } from "../learn/books";
import { hasPart, LANGUAGES } from "../learn/content";
import { AGAIN, GAMES, kindAt, testAt, tempoOf } from "../learn/free";
import { pairsMissed } from "../learn/missed";
import { ownPlace } from "../learn/own";
import { branchPathOf, findStop, pathOf, usualOf } from "../learn/path";
import { Seen } from "../learn/seen";
import { textForTest, textForWeek } from "../learn/standalone";
import { textFor, textForRepair, type TextRequest } from "../learn/texts";
import { typable } from "../learn/typable";
import type { Course, PathState, Stop, Text, Unit } from "../learn/types";
import { LETTERS_IN_A_WORD, type Manner, partsOf, type Run } from "../model";
import { app } from "./app.svelte";

export interface Exercise {
  /** What its run has to write: the page of a book also says where it starts. */
  readonly place: string;
  /** What is typed: not always the language of the settings. */
  readonly language: string;
  readonly text: Text;
  readonly manner: Manner;
  /** Letters that the hands show at once, in lower case. */
  readonly fresh: ReadonlySet<string>;
  /** How long it takes at the usual speed, or at the speed that a game asks for. */
  readonly minutes: number;
  /** The clock ends it, not the text. */
  readonly seconds?: number;
  /** Its `kind` says what there is to do. A test, a book or a repair has none. */
  readonly stop?: Stop;
  /** The unit whose letters it uses. */
  readonly unit?: Unit;
  /** Pairs of letters that slow this person down, when the whole unit is about them. */
  readonly pairs?: readonly string[];
  /** Only of a book, or of a text of one's own. */
  readonly page?: PageInfo;
}

/** A page of a book: where it stands, and where the one after it does. */
export interface PageInfo {
  readonly book: Book;
  readonly now: Progress;
  readonly after: Progress;
  /** Letters of a page, more or less. */
  readonly letters: number;
  /** Characters that this keyboard types as `?`. */
  readonly odd: string;
}

type Made = Pick<Exercise, "text" | "minutes"> & Partial<Exercise>;

/** Minutes of what is not on the path, and has no length of its own. */
const GAME = 1.5;
const FREE = 2;
/** The clock ends a sprint, and nobody should get to the end of its text before. */
const SPARE = 5;

/** Pairs of letters that come first in a text made for somebody. */
const MOST_PAIRS = 8;
/** Milliseconds that a text waits to know which they are: some key logs are only on the server. */
const PATIENCE = 200;

/** Finds the text of a place. */
type Maker = (place: string, language: string) => Promise<Made | undefined>;

const MAKERS: Readonly<Record<string, Maker>> = {
  stop: onPath,
  review: onPath,
  skip: onPath,
  hard: async (place, language) =>
    (await onPath(place, language)) ??
    // One of another week would give nothing to whoever types it.
    (place.endsWith(`.${weekOf(app.today)}`)
      ? {
          text: await textForWeek(
            language,
            place.slice(-8),
            hiddenIn(language),
            await app.keyboard(),
          ),
          minutes: params.hard.minutes,
        }
      : undefined),
  async repair(place, language) {
    // Only the day before can still be saved, and only once.
    const { repair } = app.streak;
    if (!repair || place !== `repair:${repair.day}`) return undefined;
    const request = await requestFor(place, language);
    const { unit } = request;
    return { text: await textForRepair(request), minutes: params.streak.repairMinutes, unit };
  },
  book,
  text: ownText,
  test,
  game,
  async pairs(place, language) {
    const asked = askedAt(place);
    if (!asked) return undefined;
    // A pair can hold a point or a hyphen too, so what counts is its length.
    const letters = Array.from(asked);
    const slow = letters.flatMap((one, at) =>
      at % 3 === 0 ? [one + (letters[at + 1] ?? "")] : [],
    );
    // Marks are only in the sentences.
    const kind = /^[\p{L} ]+$/u.test(slow.join("")) ? "words" : "sentences";
    return training(`pairs:${language}.${encodeURIComponent(asked)}`, language, { kind, slow });
  },
  async words(place, language) {
    const asked = askedAt(place);
    if (!asked) return undefined;
    return training(`words:${language}.${encodeURIComponent(asked)}`, language, {
      kind: "sentences",
      source: `given:${asked}`,
      slow: [],
    });
  },
  async code(place, language) {
    const [, code = ""] = partsOf(place);
    if (!hasPart(`code/${code}`)) return undefined;
    const request = await requestFor(place, language);
    const stop: Stop = { id: place, kind: "text", minutes: FREE };
    const source = `file:code/${code}.txt`;
    const known = typable(request.layout);
    return made({
      ...request,
      unit: { ...request.unit, id: place, source, known, keys: [] },
      stop,
    });
  },
};

/**
 * Everything that the lesson needs to begin, or nothing when this browser has no text for that
 * place: there is none, or its text comes from the server (`exam`, `duel`, `race`) or from its own
 * page (`start`). It fails when a part of the content cannot be downloaded.
 */
export async function exerciseAt(place: string): Promise<Exercise | undefined> {
  const [kind = "", named] = partsOf(place);
  const known = LANGUAGES.some(({ code }) => code === named);
  const language = known && named ? named : app.settings.language;
  const found = Object.hasOwn(MAKERS, kind) ? await MAKERS[kind]?.(place, language) : undefined;
  if (!found || found.text.lines.length === 0) return undefined;
  const fresh = new Set(found.text.fresh.toLowerCase());
  return { place, language, manner: app.settings.manner, fresh, ...found };
}

/**
 * A text full of what somebody wants to train. Its place is what a run writes: without accents,
 * however the address was written.
 */
async function training(
  place: string,
  language: string,
  {
    kind,
    slow,
    source = "own",
  }: { kind: "words" | "sentences"; slow: readonly string[]; source?: string },
): Promise<Made> {
  const request = await requestFor(place, language);
  // A test has every letter: what is slow there can have some that the path has not taught yet.
  const asked = askedAt(place)?.replaceAll("-", "") ?? "";
  const known = new Set([...request.unit.known, ...Array.from(asked)]);
  const unit = { ...request.unit, id: place, source, known, keys: [] };
  const stop: Stop = { id: place, kind, minutes: FREE };
  return { ...(await made({ ...request, slow, unit, stop })), place };
}

/** `ch-hé` for `pairs:it.ch-h%C3%A9`, or nothing when there are none. */
function askedAt(place: string): string | undefined {
  try {
    return decodeURIComponent(/^[^:]+:[^.]+\.(.+)$/u.exec(place)?.[1] ?? "");
  } catch {
    return undefined;
  }
}

const hiddenIn = (language: string) => new Set(app.info?.hidden[language]);

const timesAt = (place: string) => app.runs.filter((run) => run.place === place).length;

const pathIn = (course: Course): PathState =>
  (course === app.course && app.path) || pathOf(course, app.runs, app.events);

/** What every text is made from. The unit is the one where the path is now. */
async function requestFor(place: string, language: string): Promise<Omit<TextRequest, "stop">> {
  const [course, layout, slow] = await Promise.all([
    app.courseIn(language),
    app.keyboard(),
    slowPairs(),
  ]);
  const path = pathIn(course);
  const due =
    app.runs.length === 0
      ? []
      : await soon(import("./numbers").then(({ dueNow }) => dueNow(path.unit.known)));
  return {
    course,
    layout,
    unit: path.unit,
    usual: usualOf(app.runs, language, place),
    seed: timesAt(place),
    hidden: hiddenIn(language),
    slow,
    due,
    seen: new Seen(app.runs),
  };
}

async function made(request: TextRequest): Promise<Made> {
  const { stop, unit, slow } = request;
  const pairs = unit.source === "own" && slow.length > 0 ? { pairs: slow } : {};
  return { text: await textFor(request), minutes: stop.minutes, stop, unit, ...pairs };
}

async function onPath(place: string, language: string): Promise<Made | undefined> {
  const request = await requestFor(place, language);
  const found = findStop(request.course, place);
  if (!found) return undefined;
  const { kind, minutes } = found.stop;
  if (kind === "sprint")
    return {
      ...(await made({ ...request, ...found, usual: SPARE * request.usual })),
      seconds: 60 * minutes,
    };
  const branch = request.course.branches.find(({ id }) => id === found.unit.group);
  const path = branch
    ? branchPathOf(request.course, branch, app.runs, app.events)
    : pathIn(request.course);
  // A challenge asks for less after every try, and only the path knows how many there were.
  const step = path?.stopsOf(found.unit).find((one) => one.place === place);
  const { stop } = step ?? found;
  if (!place.startsWith("review:")) return made({ ...request, ...found, stop });
  // What went wrong comes before what is slow.
  const wrong = step?.because ? await wrongPairs(step.because) : [];
  const slow = [...new Set([...wrong, ...request.slow])].slice(0, MOST_PAIRS);
  return made({ ...request, ...found, slow });
}

async function wrongPairs(run: Run): Promise<readonly string[]> {
  // Without its key log the review keeps to the keys of its unit.
  const strokes = await soon(app.strokes(run.id));
  return strokes.length > 0 ? pairsMissed(run, strokes) : [];
}

async function slowPairs(): Promise<readonly string[]> {
  // Before the first run there is nothing to measure, and nothing more to download.
  if (app.runs.length === 0) return [];
  const pairs = await soon(import("./numbers").then(({ slowNow }) => slowNow()));
  return pairs.slice(0, MOST_PAIRS);
}

/** Nothing, rather than a lesson that opens late or not at all. */
function soon<Item>(items: Promise<readonly Item[]>): Promise<readonly Item[]> {
  const late = new Promise<readonly Item[]>((resolve) => {
    setTimeout(resolve, PATIENCE, []);
  });
  return Promise.race([items, late]).catch(() => []);
}

async function book(place: string): Promise<Made | undefined> {
  // `book:it.pinocchio.3.120`, or `book:it.pinocchio` for the page where the person is.
  const [, folder = "", name = "", paragraph, character] = partsOf(place);
  const id = `${folder}/${name}`;
  if (!hasPart(`books/${id}`)) return undefined;
  // Nobody meets a book before the end of the path.
  const { bookmarkOf, bringBook, loadBook } = await import("../learn/books");
  const mark = pointOf(paragraph, character) ?? bookmarkOf(id, app.runs);
  const opened = await loadBook(id, mark);
  // What is missing is asked for again with the next page.
  bringBook(id).catch(() => {});
  return pageAt(`book:${folder}.${name}`, opened, mark, folder);
}

/** `text:<id>.3.120`, or `text:<id>` for the page where the person is. */
async function ownText(place: string, language: string): Promise<Made | undefined> {
  const [, id = "", paragraph, character] = partsOf(place);
  const kept = app.texts.find((one) => one.id === id);
  if (!kept) return undefined;
  const text = await app.textOf(id);
  if (text === undefined) return undefined;
  const { bookmarkOf, progressOf, readBook } = await import("../learn/books");
  const own = readBook(ownPlace(id), kept.author, text, kept.title);
  const mark = pointOf(paragraph, character) ?? bookmarkOf(own.id, app.runs);
  // Whoever comes back after the last page begins again.
  const over = progressOf(own, mark).share === 1;
  return pageAt(own.id, own, over ? { paragraph: 0, character: 0 } : mark, language);
}

const pointOf = (paragraph?: string, character?: string): Bookmark | undefined =>
  paragraph === undefined
    ? undefined
    : { paragraph: Number(paragraph), character: Number(character) };

async function pageAt(
  place: string,
  opened: Book,
  mark: Bookmark,
  language: string,
): Promise<Made> {
  const { PAGE, pageOf, progressOf } = await import("../learn/books");
  const layout = await app.keyboard();
  const letters = usualOf(app.runs, language) * PAGE;
  const { from, next, odd, ...text } = pageOf(opened, mark, letters, layout);
  return {
    place: `${place}.${from.paragraph}.${from.character}`,
    text,
    minutes: PAGE,
    page: {
      book: opened,
      now: progressOf(opened, from),
      after: progressOf(opened, next),
      letters,
      odd,
    },
  };
}

/** In a test the text goes on: a mistake must not cost more than the time to make it. */
async function test(place: string, language: string): Promise<Made | undefined> {
  const wanted = testAt(place);
  if (!wanted) return undefined;
  const { amount, unit, of } = wanted;
  const base = place.replace(AGAIN, "");
  const last = app.runs.findLast((run) => run.place.replace(AGAIN, "") === base);
  const again = place.endsWith(AGAIN) && last?.language === language;
  const usual = usualOf(app.runs, language);
  return {
    text: again
      ? { lines: last.lines, glue: " ", fresh: "" }
      : await textForTest({
          language,
          layout: await app.keyboard(),
          length: unit === "s" ? { seconds: amount } : { words: amount },
          of,
          // Whatever their length: a longer one would begin with the words of the one before.
          seed: app.runs.filter((run) => kindAt(run.place) === "test").length,
          hidden: hiddenIn(language),
        }),
    manner: "flow",
    ...(unit === "s"
      ? { seconds: amount, minutes: amount / 60 }
      : { minutes: (amount * LETTERS_IN_A_WORD) / usual }),
  };
}

/** `game:rain.7`: with the letters known so far, as fast as that level goes. */
async function game(place: string, language: string): Promise<Made | undefined> {
  const [, name, level] = partsOf(place);
  const kind = GAMES.find((one) => one === name);
  if (!kind) return undefined;
  const request = await requestFor(place, language);
  const usual = tempoOf(Number(level) || 1) * LETTERS_IN_A_WORD;
  return made({ ...request, usual, stop: { id: `game:${kind}`, kind, minutes: GAME } });
}
