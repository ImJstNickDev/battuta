/** What comes after a text: the ball lands on it. */
import { gamePlace, GAMES, levelOf } from "../../learn/free";
import { ownPlace } from "../../learn/own";
import { partsOf } from "../../model";
import { m } from "../../paraglide/messages";
import { app, type Outcome } from "../../state/app.svelte";
import { chapterName, pagesFrom, pagesOf } from "../path/book";
import { named, rowOf, spotOf } from "../path/items";
import type { Task } from "./task";
import { wayOf } from "./way";

export interface Next {
  readonly name: string;
  readonly detail: string;
  /** Where it is typed. Nothing for the path. */
  readonly place?: string;
  /** A page to go to, when it is neither a text nor the one where this began. */
  readonly to?: string;
  /** Stops still to do in the unit, its challenge too. */
  readonly left: number;
  /** It is the same text, to be tried again. */
  readonly again?: boolean;
  /** Letters right out of 100 that the next try asks for. */
  readonly needed?: number;
}

/** Not a part of the path: somebody has chosen it. */
export const isFree = (place: string): boolean => /^(?:test|game|code|pairs|text):/u.test(place);

const HOME: Pick<Next, "detail" | "left"> = { detail: "", left: 0 };

export function nextOf(task: Task, { passed, opened, over }: Outcome): Next {
  const { place, unit, stop, name, needed, page } = task;
  const [kind = "", folder = "", title = ""] = partsOf(place);
  // The page after this one, unless the book is over.
  if (page) {
    const { book, now, after, letters } = page;
    if (after.share >= 1)
      return isFree(place)
        ? { ...HOME, name: m.free_name() }
        : { ...HOME, name: m.path_choose(), to: "/branches" };
    const next = pagesFrom(book, after, letters);
    return {
      ...HOME,
      // A new chapter is worth more than a page.
      ...(after.chapter > now.chapter
        ? { name: chapterName(book, after.chapter), detail: pagesOf(after, letters) }
        : { name: m.lesson_next_page(), detail: next }),
      place: kind === "text" ? ownPlace(folder) : `book:${folder}.${title}`,
    };
  }
  const game = GAMES.find((one) => kind === "game" && one === folder);
  if (game) {
    const level = levelOf(game, app.runs, app.path?.usual ?? 0);
    return { ...HOME, name: m.free_level({ level }), detail: name, place: gamePlace(game, level) };
  }
  // Of what somebody has chosen there is always more.
  if (isFree(place)) return { ...HOME, name: m.lesson_once_more(), detail: name, place };
  const { path, course } = app;
  const way = (unit && course && wayOf(course, unit)) ?? path;
  const same = unit && way?.stopsOf(unit).find((one) => one.place === place);
  // Unless a review has come before it: that one is next.
  if (passed === false && same?.state !== "later") {
    // Every try asks for a little less.
    const now = same?.stop.needed ?? needed ?? 0;
    const detail = m.path_challenge_task({ needed: now });
    return { name, detail, place, left: 0, again: true, needed: now };
  }
  if (opened)
    return {
      ...HOME,
      name: named(opened.names),
      detail: course ? spotOf(course, opened) : "",
    };
  if (over) return { ...HOME, name: m.path_choose(), to: "/branches" };
  if (!way) return { ...HOME, name: m.path_name() };
  if (way.finished) return { ...HOME, name: m.path_choose() };
  const { items } = rowOf(way, way.unit, { name: "", hint: "" });
  const now = items.find((item) => item.state === "now");
  if (!now?.place) return { ...HOME, name: named(way.unit.names) };
  // An old stop, done again, says nothing of the unit that is open.
  const left =
    stop && unit?.id === way.unit.id
      ? items.filter(({ state, extra }) => state !== "done" && !extra).length
      : 0;
  return { name: now.name, detail: now.time, place: now.place, left };
}
