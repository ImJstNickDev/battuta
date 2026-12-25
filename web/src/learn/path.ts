/** Where somebody is on a path. Pure: the same facts always give the same path. */
import params from "../../../shared/params.json" with { type: "json" };
import { accuracyOf, type Event, figureOf, type Run, speedOf } from "../model";
import { coveredPlace, isLook } from "./look";
import type { Branch, Course, PathState, Section, Stop, StopState, Unit } from "./types";

/** What all the tries at one place say. */
interface Tries {
  readonly first: Run;
  count: number;
  stars: number;
  /**
   * The best precision, ever and after the path was last given a beginning. In the challenge of a
   * unit it has what the tries before it are worth.
   */
  best: number;
  recent: number;
}

const NOBODY: Omit<Tries, "first"> = { count: 0, stars: 0, best: -1, recent: -1 };

/**
 * What the challenge of a unit no longer asks for after some tries, in letters out of 100: whoever
 * makes many mistakes has to go on too. It is more at every try, 2 and 4 and 6, or the least
 * precise would lose ten in a row. What nobody needs, to jump ahead or to win a pause, stays.
 */
const easier = (place: string, tries: number): number =>
  place.startsWith("stop:") && place.endsWith(".challenge")
    ? (params.challenge.easier * tries * (tries + 1)) / 2
    : 0;

/** The path of the units that everybody has in common. */
export function pathOf(course: Course, runs: readonly Run[], events: readonly Event[]): PathState {
  return follow(course, course.units, runs, events);
}

/** The path inside a branch, with the same rules. A book has no stops, so it has no path either. */
export function branchPathOf(
  course: Course,
  branch: Branch,
  runs: readonly Run[],
  events: readonly Event[],
): PathState | undefined {
  return branch.units.length > 0 ? follow(course, branch.units, runs, events) : undefined;
}

function follow(
  course: Course,
  units: readonly Unit[],
  runs: readonly Run[],
  events: readonly Event[],
): PathState {
  const indexes = new Map(units.map(({ id }, index) => [id, index]));
  const [begin, since] = beginningOf(course, indexes, events);
  const { tries, paces } = read(course.language, runs, since);
  const at = (place: string) => tries.get(place) ?? NOBODY;

  // The first unit whose challenge is still to pass. Nothing before the furthest one passed can
  // call back: a later version of the course may have put a new unit there.
  const passed = units.map(({ id }) => at(`stop:${id}.challenge`));
  let now = begin;
  const behind = units.map((unit, index) => {
    const needed = neededIn(unit);
    const ways = [passed[index] ?? NOBODY, at(`skip:${unit.id}`), at(`skip:${unit.group}`)];
    if (ways.some(({ recent }) => recent >= needed)) now = Math.max(now, index + 1);
    return ways.some(({ best }) => best >= needed);
  });
  while (behind[now]) now += 1;
  const finished = now >= units.length;

  const stateOf = (unit: Unit) => {
    const index = indexes.get(unit.id);
    if (index === undefined) return "later";
    if (index < now || behind[index]) return "done";
    return index === now ? "now" : "later";
  };

  const stopsOf = (unit: Unit): StopState[] => {
    const state = stateOf(unit);
    const last = unit.stops.findIndex(({ kind }) => kind === "challenge");
    const reviews = unit.stops.flatMap((stop, index) => {
      const because = tries.get(placeOf(stop))?.first;
      if (!because || index > last || accuracyOf(because.score) >= params.review.under) return [];
      const place = `review:${stop.id}`;
      const before = Math.min(index + params.review.after, last);
      // The bad run may arrive late, from another device: what is already behind stays there.
      const passedBy =
        state === "done" ||
        unit.stops.slice(Math.max(before, index + 1)).some((one) => tries.has(placeOf(one)));
      if (passedBy && !tries.has(place)) return [];
      return [{ before, stop, place, because }];
    });

    let open = state === "now";
    const step = (stop: Stop, place: string, because?: Run): StopState => {
      const { stars, best, count } = at(place);
      const done = stop.needed === undefined ? state === "done" || best >= 0 : best >= stop.needed;
      const over = done || (state === "done" && stop.kind !== "hard");
      const current = !over && (open || state === "done");
      if (current) open = false;
      return {
        stop:
          stop.needed === undefined || over
            ? stop
            : { ...stop, needed: Math.max(0, stop.needed - easier(place, count)) },
        place,
        state: over ? "done" : current ? "now" : "later",
        stars,
        review: because !== undefined,
        ...(because && { because }),
      };
    };
    return unit.stops.flatMap((stop, index) => [
      ...reviews
        .filter(({ before }) => before === index)
        .map((review) => step(reviewOf(review.stop), review.place, review.because)),
      step(stop, placeOf(stop)),
    ]);
  };

  const unit = units[Math.min(now, units.length - 1)];
  if (!unit) throw new Error(`${course.language}: a course without units`);
  const stops = stopsOf(unit);
  const open = stops.findIndex(({ state }) => state === "now");
  return {
    course,
    unit,
    at: open < 0 ? stops.length - 1 : open,
    finished,
    usual: paces.at(`stop:${units[0]?.id ?? ""}`),
    skipped: new Set(
      units
        .filter(
          (one, index) => stateOf(one) === "done" && (passed[index]?.best ?? -1) < neededIn(one),
        )
        .map(({ id }) => id),
    ),
    stopsOf,
    stateOf,
  };
}

/** The unit where the path was last told to begin, and when. */
function beginningOf(
  { instead }: Course,
  indexes: ReadonlyMap<string, number>,
  events: readonly Event[],
): readonly [index: number, since: number] {
  let index = 0;
  let since = 0;
  for (const event of events) {
    if (event.kind !== "start" || event.at < since) continue;
    const { unit } = event.data;
    const found = indexes.get(instead?.[unit] ?? unit);
    if (found !== undefined) [index, since] = [found, event.at];
  }
  return [index, since];
}

interface Reading {
  readonly tries: ReadonlyMap<string, Tries>;
  readonly paces: Paces;
}

/** The path and all its branches ask the same of the same runs, on one page. */
const readings = new WeakMap<
  readonly Run[],
  { readonly length: number; readonly of: Map<string, Reading> }
>();

function read(language: string, runs: readonly Run[], since: number): Reading {
  let known = readings.get(runs);
  // The simulated people go on adding to the same list.
  if (known?.length !== runs.length) {
    known = { length: runs.length, of: new Map() };
    readings.set(runs, known);
  }
  const name = `${language} ${since}`;
  let reading = known.of.get(name);
  if (!reading) known.of.set(name, (reading = readAll(language, runs, since)));
  return reading;
}

/** Everything that the path needs to know about the runs, in one go: there can be thousands. */
function readAll(language: string, runs: readonly Run[], since: number): Reading {
  const tries = new Map<string, Tries>();
  const paces = new Paces();
  for (const run of inOrder(runs)) {
    if (/^(?:stop|review|skip|hard):/u.test(run.place)) {
      const accuracy = accuracyOf(run.score);
      let known = tries.get(run.place);
      if (!known) tries.set(run.place, (known = { first: run, ...NOBODY }));
      if (known.stars < 3) {
        const { end, precise, fast } = marksOf(run, paces.at(run.place));
        known.stars = Math.max(known.stars, Number(end) + Number(precise) + Number(fast));
      }
      const worth = accuracy + easier(run.place, known.count++);
      known.best = Math.max(known.best, worth);
      if (run.at >= since) known.recent = Math.max(known.recent, worth);
    }
    if (saysSpeed(run, language)) paces.add(run);
  }
  return { tries, paces };
}

/** Runs come from several devices, so the order of the list says nothing. */
function inOrder(runs: readonly Run[]): readonly Run[] {
  const sorted = runs.every((run, index) => index === 0 || (runs[index - 1]?.at ?? 0) <= run.at);
  return sorted ? runs : runs.toSorted((a, b) => a.at - b.at);
}

/** The speeds that somebody has as a rule, from all the runs in a language. */
export function pacesOf(runs: readonly Run[], language: string): Paces {
  const paces = new Paces();
  for (const run of inOrder(runs)) if (saysSpeed(run, language)) paces.add(run);
  return paces;
}

/** Letters a minute, as a rule, in texts like the one of a place. Words, if it is not said. */
export const usualOf = (runs: readonly Run[], language: string, place = ""): number =>
  pacesOf(runs, language).at(place);

/**
 * In the rain it is the words that set the pace, and a few letters say little. The very first line
 * was typed in the way of before: it says nothing about ten fingers that start from the F and the J.
 */
const saysSpeed = ({ language, place, score }: Run, wanted: string): boolean =>
  language === wanted &&
  (!isLook(place) || place === coveredPlace(language)) &&
  !score.words &&
  score.typed >= params.speed.shortest;

/**
 * Signs and digits take longer than words, for everybody: code, commands and numbers have a speed
 * of their own. Of a place it is what `code` is in `stop:it.code.rust.simple.2`, or `code:python`.
 */
const sortOf = (place: string): string =>
  /^(?:[a-z]+:[\w-]+\.)?(code|terminal|numbers)\b/u.exec(place)?.[1] ?? "";

class Paces {
  readonly #paces = new Map<string, Pace>();
  /** From the line with the hands covered: all that is known until something else is typed. */
  #guess: number | undefined;

  add({ place, score }: Run): void {
    const sort = sortOf(place);
    if (isLook(place)) {
      this.#guess = speedOf(score);
      return;
    }
    let pace = this.#paces.get(sort);
    if (!pace) {
      this.#paces.set(sort, (pace = new Pace()));
      // The stars of the first stops were counted with it, and nobody loses one.
      if (!sort && this.#guess !== undefined) pace.add(this.#guess);
    }
    pace.add(speedOf(score));
  }

  /** Whether something like it has been typed already. */
  knows(place: string): boolean {
    const sort = sortOf(place);
    return this.#paces.has(sort) || (sort === "" && this.#guess !== undefined);
  }

  /** Letters a minute. Before the first text with many signs it is a guess, from the words. */
  at(place: string): number {
    const sort = sortOf(place);
    const words = this.#paces.get("")?.middle ?? this.#guess ?? params.speed.first;
    return this.#paces.get(sort)?.middle ?? (sort ? params.speed.signs * words : words);
  }
}

/** The middle one of the latest speeds. Every run asks for it, and there can be thousands. */
class Pace {
  readonly #latest: number[] = [];
  /** The same, from the slowest. */
  readonly #sorted: number[] = [];

  add(speed: number): void {
    const place = this.#sorted.findIndex((other) => other > speed);
    this.#sorted.splice(place < 0 ? this.#sorted.length : place, 0, speed);
    if (this.#latest.push(speed) <= params.speed.window) return;
    this.#sorted.splice(this.#sorted.indexOf(this.#latest.shift() ?? 0), 1);
  }

  get middle(): number {
    const half = this.#sorted.length / 2;
    const [low = 0, high = 0] = [this.#sorted[Math.ceil(half) - 1], this.#sorted[Math.floor(half)]];
    return (low + high) / 2;
  }
}

/** One star each: for the end, for precision, for the usual speed (in the rain, for the words taken). */
export interface Marks {
  readonly end: boolean;
  readonly precise: boolean;
  readonly fast: boolean;
}

/** In whole words a minute, as the pages show them: `12, as a rule 12` has to be a star. */
const inWords = (speed: number) => figureOf(speed, "words");

/**
 * What the third star asks for in a game. A word of the rain is taken in the end, after a mistake
 * too. In the others one mistake loses a whole word, or the beat: 80 there is 95 letters in 100.
 */
export const wordsNeeded = ({ glue, score }: Pick<Run, "glue" | "score">): number =>
  Math.ceil(((glue ? params.stars.game : params.stars.rain) * (score.words?.all ?? 0)) / 100);

/** Enough for the third star, if the letters are right too. */
export const isQuick = (run: Pick<Run, "glue" | "score">, usual: number): boolean =>
  run.score.words
    ? run.score.words.taken >= wordsNeeded(run)
    : inWords(speedOf(run.score)) >= inWords(usual);

export function marksOf(run: Run, usual: number): Marks {
  const accuracy = accuracyOf(run.score);
  return {
    end: true,
    precise: accuracy >= params.stars.accuracy,
    // Pressing anything as fast as possible is not speed.
    fast: isQuick(run, usual) && accuracy >= params.review.under,
  };
}

/** The challenge that jumps over a unit, or a whole section, for whoever knows it already. */
export function skipOf(what: Unit | Section): Stop {
  const unit = "units" in what ? what.units.at(-1) : what;
  const needed = unit ? neededIn(unit) : params.challenge.late;
  return { id: what.id, kind: "challenge", minutes: params.challenge.minutes, needed };
}

const neededIn = (unit: Unit): number =>
  unit.stops.find(({ kind }) => kind === "challenge")?.needed ?? params.challenge.late;

/** The review that a bad stop adds. */
const reviewOf = ({ id }: Stop): Stop => ({
  id: `${id}.review`,
  kind: "review",
  minutes: params.review.minutes,
});

/** Where a stop of the course is typed. */
const placeOf = ({ kind, id }: Stop): string => (kind === "hard" ? `hard:${id}` : `stop:${id}`);

interface Found {
  readonly unit: Unit;
  readonly stop: Stop;
}

/** Whoever looks at a long past asks for the stop of every run. */
const places = new WeakMap<Course, ReadonlyMap<string, Found>>();

/** The stop of a place, and the unit whose letters it uses: the last one, for a whole section. */
export function findStop(course: Course, place: string): Found | undefined {
  let known = places.get(course);
  if (!known) places.set(course, (known = new Map(placesIn(course))));
  return known.get(place);
}

function* placesIn(course: Course): Generator<readonly [place: string, found: Found]> {
  for (const group of [...course.sections, ...course.branches]) {
    for (const unit of group.units) {
      yield [`skip:${unit.id}`, { unit, stop: skipOf(unit) }];
      for (const stop of unit.stops) {
        yield [placeOf(stop), { unit, stop }];
        yield [`review:${stop.id}`, { unit, stop: reviewOf(stop) }];
      }
    }
    const last = group.units.at(-1);
    if (last) yield [`skip:${group.id}`, { unit: last, stop: skipOf(group) }];
  }
}
