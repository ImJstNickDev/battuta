/** What can wait until nobody is waiting: the first page is there, and works. */
import { hasPart, loadCommon, loadNumbers, loadRare, loadSentences } from "../learn/content";
import { branchPathOf } from "../learn/path";
import { textFor } from "../learn/texts";
import type { Course, Unit } from "../learn/types";
import { app } from "../state/app.svelte";
import { idle } from "./idle";
import { renewReminder } from "./reminder";
import { canServe, serve, settle } from "./worker";

/** Units ahead whose texts are kept: about a week of practice. */
const AHEAD = 5;
/** Letters a minute: at fewer, a short review leaves out what is far behind. */
const ROOM = 120;

/** Units whose texts are here, each with its keyboard. */
const loaded = new Set<string>();

/** Again whenever the person, the unit or the keyboard is another one, or the network is back. */
export async function settleDown(): Promise<void> {
  const me = app.info?.me;
  await Promise.all([
    // A browser can refuse it, with the rest of the storage.
    canServe && serve().then(loadAhead).then(settle).catch(console.error),
    me && app.online && renewReminder(me.id),
  ]);
}

/**
 * Loads what the coming stops are made of, so that it is here when the network is not. A text
 * asks for its parts by itself, when it has room for all of them.
 */
async function loadAhead(): Promise<void> {
  const { path, layout } = app;
  if (!path || !layout) return;
  const { course } = path;
  // The games stay with the last unit of the path when it is over.
  for (const unit of new Set([...(await unitsAhead(course)), path.unit])) {
    const name = `${unit.id} ${layout.id}`;
    if (loaded.has(name)) continue;
    // Two stops of the same kind are made of the same parts.
    const kinds = new Map(unit.stops.map((stop) => [stop.kind, stop]));
    for (const stop of kinds.values()) {
      await idle();
      const request = { course, unit, stop, layout, usual: ROOM, seed: 0, slow: [] };
      await textFor({ ...request, hidden: new Set() });
    }
    loaded.add(name);
  }
  // What comes back, the tests, the challenge of the week, what saves a day and the exercises on
  // slow words take from the whole language.
  const { language } = course;
  await Promise.all([
    loadCommon(language),
    loadRare(language),
    loadSentences(language),
    loadSentences(language, ["early"]),
    hasPart(`languages/${language}/numbers`) && loadNumbers(language),
  ]);
}

/** The units to come: of the path, or of the branch that is open after it. */
export async function unitsAhead(course: Course): Promise<readonly Unit[]> {
  const { path, settings, runs, events } = app;
  const id = path?.finished && settings.branch[course.language];
  const branch = course.branches.find((one) => one.id === id);
  if (branch?.book) await openBook(branch.book);
  const units = branch ? branch.units : course.units;
  const now = branch ? branchPathOf(course, branch, runs, events) : path;
  if (!now || now.finished) return [];
  const from = units.indexOf(now.unit);
  return units.slice(from, from + AHEAD);
}

/** The chapter that somebody is reading, and the next one. */
async function openBook(id: string): Promise<void> {
  const { bookmarkOf, loadBook, progressOf } = await import("../learn/books");
  const mark = bookmarkOf(id, app.runs);
  const book = await loadBook(id, mark);
  const behind = book.chapters.slice(0, progressOf(book, mark).chapter + 1);
  const paragraph = behind.reduce((sum, { count }) => sum + count, 0);
  await loadBook(id, { paragraph, character: 0 });
}
