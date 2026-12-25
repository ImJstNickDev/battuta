/**
 * What there is to type at a place. A part of its own, because only whoever types needs the
 * recipes of the texts.
 */
import params from "../../../shared/params.json" with { type: "json" };
import { replay } from "../engine/replay";
import { characters, isBlank } from "../engine/typing";
import type { Bookmark } from "../learn/books";
import { hasPart, LANGUAGES, loadLayout } from "../learn/content";
import { AGAIN, GAMES, testAt, tempoOf } from "../learn/free";
import { branchPathOf, findStop, pathOf, usualOf } from "../learn/path";
import { textFor, textForRepair, textForTest, textForWeek, type TextRequest } from "../learn/texts";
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
  /** A page of a book: characters that this keyboard types as `?`, and whether it is the last. */
  readonly page?: { readonly odd: string; readonly last: boolean };
}

type Made = Pick<Exercise, "text" | "minutes"> & Partial<Exercise>;

/** Minutes of what is not on the path, and has no length of its own. */
const PAGE = 3;
const GAME = 1.5;
const FREE = 2;
/** The clock ends a sprint, and nobody should get to the end of its text before. */
const SPARE = 5;

/** Pairs of letters that come first in a text made for somebody. */
const MOST_PAIRS = 8;
/** Milliseconds that a text waits to know which they are. The next one will have them. */
const PATIENCE = 200;

/** Finds the text of a place. */
type Maker = (place: string, language: string) => Promise<Made | undefined>;

const MAKERS: Readonly<Record<string, Maker>> = {
  stop: onPath,
  review: onPath,
  skip: onPath,
  hard: async (place, language) =>
    (await onPath(place, language)) ??
    (/\.\d{4}-W\d\d$/u.test(place)
      ? {
          text: await textForWeek(language, place.slice(-8), hiddenIn(language)),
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
  test,
  game,
  async pairs(place, language) {
    const asked = pairsAt(place);
    if (!asked) return undefined;
    // What a run writes has no accents, however the address was written.
    const own = `pairs:${language}.${encodeURIComponent(asked)}`;
    const request = await requestFor(own, language);
    // A pair can hold a point or a hyphen too, so what counts is its length.
    const letters = Array.from(asked);
    const slow = letters.flatMap((one, at) =>
      at % 3 === 0 ? [one + (letters[at + 1] ?? "")] : [],
    );
    // Words are full of any pair of letters. Marks are only in the sentences.
    const kind = /^[\p{L} ]+$/u.test(slow.join("")) ? "words" : "sentences";
    const unit = { ...request.unit, id: own, source: "own", keys: [] };
    const stop: Stop = { id: own, kind, minutes: FREE };
    return { ...(await made({ ...request, slow, unit, stop })), place: own };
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

/** `ch-hé` for `pairs:it.ch-h%C3%A9`, or nothing when there are none. */
function pairsAt(place: string): string | undefined {
  try {
    return decodeURIComponent(/^pairs:[^.]+\.(.+)$/u.exec(place)?.[1] ?? "");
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
    loadLayout(app.settings.layout),
    slowPairs(),
  ]);
  const path = pathIn(course);
  return {
    course,
    layout,
    unit: path.unit,
    usual: path.usual,
    seed: timesAt(place),
    hidden: hiddenIn(language),
    slow,
  };
}

async function made(request: TextRequest): Promise<Made> {
  const { stop, unit } = request;
  return { text: await textFor(request), minutes: stop.minutes, stop, unit };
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
  if (!place.startsWith("review:")) return made({ ...request, ...found });
  const branch = request.course.branches.find(({ id }) => id === found.unit.group);
  const path = branch
    ? branchPathOf(request.course, branch, app.runs, app.events)
    : pathIn(request.course);
  const because = path?.stopsOf(found.unit).find((one) => one.place === place)?.because;
  // What went wrong comes before what is slow.
  const wrong = because ? await wrongPairs(because) : [];
  const slow = [...new Set([...wrong, ...request.slow])].slice(0, MOST_PAIRS);
  return made({ ...request, ...found, slow });
}

/** The letters missed in a run, each with the one before it: the worst first. */
async function wrongPairs(run: Run): Promise<readonly string[]> {
  // Its key log can be erased, or on the server only: the review does without it.
  const strokes = await app.strokes(run.id).catch(() => []);
  if (strokes.length === 0) return [];
  const text = run.lines.join(run.glue);
  const { slipped } = replay(text, run.manner, strokes, run.glue);
  const cells = characters(text);
  const times = new Map<string, number>();
  for (const [at, letter] of cells.entries()) {
    const pair = `${cells[at - 1] ?? " "}${letter}`.replaceAll("\n", " ");
    if (slipped[at] && !isBlank(letter)) times.set(pair, (times.get(pair) ?? 0) + 1);
  }
  return [...times].toSorted(([, a], [, b]) => b - a).map(([pair]) => pair);
}

/** Nothing, rather than a lesson that opens late or not at all. */
async function slowPairs(): Promise<readonly string[]> {
  // Before the first run there is nothing to measure, and nothing more to download.
  if (app.runs.length === 0) return [];
  const pairs = import("./numbers").then(({ slowNow }) => slowNow());
  const late = new Promise<readonly string[]>((resolve) => {
    setTimeout(resolve, PATIENCE, []);
  });
  return (await Promise.race([pairs, late]).catch(() => [])).slice(0, MOST_PAIRS);
}

async function book(place: string): Promise<Made | undefined> {
  // `book:it.pinocchio.3.120`, or `book:it.pinocchio` for the page where the person is.
  const [, folder = "", name = "", paragraph, character] = partsOf(place);
  const id = `${folder}/${name}`;
  if (!hasPart(`books/${id}`)) return undefined;
  // Nobody meets a book before the end of the path.
  const { bookmarkOf, loadBook, pageOf } = await import("../learn/books");
  const mark: Bookmark =
    paragraph === undefined
      ? bookmarkOf(id, app.runs)
      : { paragraph: Number(paragraph), character: Number(character) };
  const [opened, layout] = await Promise.all([loadBook(id, mark), loadLayout(app.settings.layout)]);
  const { from, next, odd, ...text } = pageOf(
    opened,
    mark,
    usualOf(app.runs, folder) * PAGE,
    layout,
  );
  const count = opened.chapters.reduce((sum, chapter) => sum + chapter.count, 0);
  return {
    place: `book:${folder}.${name}.${from.paragraph}.${from.character}`,
    text,
    minutes: PAGE,
    page: { odd, last: next.paragraph >= count },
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
          layout: await loadLayout(app.settings.layout),
          length: unit === "s" ? { seconds: amount } : { words: amount },
          of,
          seed: timesAt(base),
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
