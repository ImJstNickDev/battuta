/**
 * Only for tests: people who live the whole course, through the functions that the app uses. How
 * they learn is made up after docs/research/learning.md, so nothing here is a measure of anybody.
 */
import params from "../../../shared/params.json" with { type: "json" };
import { scoreOf } from "../engine/replay";
import { below, type Random, randomFrom } from "../engine/typist";
import { addDays, seasonOf } from "../game/calendar";
import { earnedOf, levelOf, walletOf } from "../game/points";
import { rankOf, speedOf as speedAt, STANDINGS } from "../game/ranks";
import { ITEMS, obstacleTo, winsOf } from "../game/shop";
import { streakOf } from "../game/streak";
import { loadCourse, loadLayout } from "../learn/content";
import { fingersOn } from "../learn/groups";
import { courseFor } from "../learn/keyboard";
import { handOn, sortIn } from "../learn/measure";
import { pairsMissed } from "../learn/missed";
import { branchPathOf, findStop, pathOf, skipOf } from "../learn/path";
import { Seen } from "../learn/seen";
import { textForTest } from "../learn/standalone";
import { textFor, textForRepair, type TextRequest } from "../learn/texts";
import { dueOf, metIn } from "../learn/due";
import { isLeft, turnOf } from "../learn/turns";
import type { PathState, Stop, StopState, Text, Unit } from "../learn/types";
import { recentOf } from "../metrics/people";
import { type Numbers, numbersOf } from "../metrics/run";
import { slowPairs, timesOf } from "../metrics/times";
import {
  accuracyOf,
  type Event,
  type Exam,
  LETTERS_IN_A_WORD,
  type Manner,
  type Run,
  type Score,
  speedOf,
  type Stroke,
} from "../model";

export interface Person {
  readonly pace: string;
  readonly care: string;
  readonly week: string;
  readonly language: string;
  readonly keyboard: string;
  /** Words a minute on the first day, and after a very long time. */
  readonly start: number;
  readonly best: number;
  /** Hours of practice that bring them halfway between the two. */
  readonly half: number;
  /** Letters wrong at the first strike, out of 100, once their key is familiar. */
  readonly slips: number;
  /** Knows every key already. */
  readonly knows?: boolean;
  /** Fingers that are slower and miss more often, from 0 to 9: one, or those of a whole hand. */
  readonly weak?: readonly number[];
  /** Minutes for each day of the week, from Monday. */
  readonly minutes: readonly number[];
  /** Days out of 100 on which something else happens. */
  readonly away: number;
  /** Tries to jump over whatever the path lets them jump over. */
  readonly skips: boolean;
  /** Times the mistakes, in a challenge. */
  readonly nerves: number;
  /**
   * How exercises change a slow pair: the strikes that halve what it takes beyond the others, and
   * the days without them that halve what they gave. Without this, exercises do nothing.
   */
  readonly cured?: { readonly strikes: number; readonly days: number };
}

export interface Typed {
  readonly run: Run;
  readonly text: Text;
  readonly unit: Unit;
  readonly stop: Stop;
}

/** What a life leaves behind, for whoever wants to count. */
export interface Life {
  readonly person: Person;
  readonly path: PathState;
  readonly runs: readonly Run[];
  /** The keys of each run, by its id. */
  readonly strokes: Map<string, readonly Stroke[]>;
  readonly numbers: readonly Numbers[];
  readonly events: readonly Event[];
  /** What was typed at the stops of the path and of its branches. */
  readonly typed: readonly Typed[];
  readonly exams: readonly Exam[];
  /** The day, from 0, on which each section was over. */
  readonly over: ReadonlyMap<string, number>;
  /** Times that each place was typed. */
  readonly tries: ReadonlyMap<string, number>;
  /** Points ever earned, at the end of each day. */
  readonly earned: readonly number[];
  readonly bought: readonly { readonly day: number; readonly price: number }[];
  /** Steps between the rank that a season gave and the one of the real speed at its end. */
  readonly misjudged: readonly number[];
}

const DAY = 86_400_000;
/** 7 January 2030, a Monday. */
const FIRST = Date.UTC(2030, 0, 7, 12);
/** Between two texts: to look at the stars, and to press the space bar. */
const BETWEEN = 12_000;
/** Keys that a finger meets by mistake. */
const NEAR = Array.from("asdfghjklertyuiopcvbnm");
/** As many slow pairs as the app asks for in a text. */
const MOST_PAIRS = 8;

const bell = (random: Random) =>
  Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

interface Mood {
  readonly manner?: Manner;
  readonly nerves?: number;
  /** Milliseconds more before each word: it has to be remembered. */
  readonly pause?: number;
  /** Milliseconds after which the clock ends the text. */
  readonly limit?: number;
}

/** Somebody at a keyboard: hands that get better with every key. */
class Hands {
  #time = 0;
  readonly person: Person;
  readonly fingerOn: (character: string) => number;
  readonly random: Random;
  readonly #presses = new Map<string, number>();
  readonly #pairs = new Map<string, number>();
  readonly #struck = new Map<string, readonly [strikes: number, day: number]>();
  /** Days since the first one, and the pairs that its texts are made of. */
  today = 0;
  trained: ReadonlySet<string> = new Set();

  constructor(person: Person, fingerOn: (character: string) => number, random: Random) {
    this.person = person;
    this.fingerOn = fingerOn;
    this.random = random;
  }

  /** Words a minute on easy text, now: quick progress at first, then less and less. */
  get speed(): number {
    const { start, best, half } = this.person;
    const hours = this.#time / 3_600_000;
    return (best * hours + half * start) / (hours + half);
  }

  /** Everybody has pairs of letters that are slower than others. */
  #own(pair: string): number {
    let own = this.#pairs.get(pair);
    if (own === undefined) this.#pairs.set(pair, (own = 0.17 * bell(this.random)));
    const { cured } = this.person;
    if (!cured || own < 0) return Math.exp(own);
    const [before, day] = this.#struck.get(pair) ?? [0, 0];
    const strikes = before * 2 ** ((day - this.today) / cured.days);
    this.#struck.set(pair, [strikes + Number(this.trained.has(pair)), this.today]);
    return Math.exp(own * 2 ** (-strikes / cured.strikes));
  }

  /** How many times longer than usual a letter takes, and how many times easier it is to miss. */
  #effort(letter: string, before: string): { times: number; risk: number } {
    const small = letter.toLowerCase();
    const { knows, weak = [] } = this.person;
    // From 1, the first time, to 0.
    const fresh = knows ? 0 : Math.exp(-(this.#presses.get(letter) ?? 0) / 120);
    const clumsy = weak.includes(this.fingerOn(letter));
    let times = 1 + 1.5 * fresh;
    if (letter === " ") times *= 0.85;
    else times *= /\p{L}/u.test(letter) ? this.#own(before + small) : 1.4;
    if (small !== letter) times += 0.6;
    if (/\s/u.test(before)) times += 0.4;
    return { times: clumsy ? times * 1.6 : times, risk: (1 + 2 * fresh) * (clumsy ? 2 : 1) };
  }

  type(text: string, mood: Mood = {}): Stroke[] {
    const { manner = "stop", nerves = 1, pause = 0, limit = Number.POSITIVE_INFINITY } = mood;
    const { random, person } = this;
    const pace = (60_000 / (this.speed * LETTERS_IN_A_WORD)) * Math.exp(0.06 * bell(random));
    // Beginners miss half as many again.
    const young = person.knows ? 1 : 1 + 0.5 * Math.exp(-this.#time / (4 * 3_600_000));
    const strokes: Stroke[] = [];
    let at = 0;
    const press = (key: string, after: number) => {
      if (strokes.length > 0) at += Math.round(Math.max(20, after));
      strokes.push({ key, at, hold: 90 });
    };
    let before = " ";
    for (const letter of text) {
      if (at > limit) break;
      // The spaces at the beginning of a line of code come by themselves.
      if (letter === " " && /[\n\t]/u.test(before)) {
        before = "\t";
        continue;
      }
      const { times, risk } = this.#effort(letter, before);
      const after = pace * times * Math.exp(0.35 * bell(random));
      if (random() < (person.slips / 100) * young * risk * nerves) {
        const near = NEAR[below(random, NEAR.length)] ?? "x";
        press(near === letter ? "#" : near, after);
        // They stop for a moment, then find it. Where the text goes on, most mistakes are erased.
        if (manner === "stop") press(letter, 300 + pace * 1.5);
        else if (random() < 0.8) {
          press("\b", 300 + pace);
          press(letter, pace);
        }
      } else press(letter, after + (before === " " ? pause : 0));
      this.#presses.set(letter, (this.#presses.get(letter) ?? 0) + 1);
      before = letter;
    }
    this.#time += at;
    return strokes;
  }
}

/**
 * Lives so many days, one after the other, from noon of the first one. The same seed gives the same
 * life.
 */
export async function live(
  person: Person,
  days: number,
  seed = 1,
  first: number = FIRST,
): Promise<Life> {
  const { language, keyboard } = person;
  const random = randomFrom(seed);
  const layout = await loadLayout(keyboard);
  const course = courseFor(await loadCourse(language), layout);
  const hands = new Hands(person, fingersOn(layout), random);
  const [sort, hand] = [sortIn(course), handOn(layout)];
  const branches = course.branches.filter(({ units }) => units.length > 0);
  const from = new Date(first).toISOString().slice(0, 10);

  const runs: Run[] = [];
  const events: Event[] = [];
  const exams: Exam[] = [];
  const typed: Typed[] = [];
  const over = new Map<string, number>();
  const tries = new Map<string, number>();
  const earned: number[] = [];
  const bought: { day: number; price: number }[] = [];
  const misjudged: number[] = [];

  const seen = new Seen();
  const numbers: Numbers[] = [];
  const kept = new Map<string, readonly Stroke[]>();
  const missed = new Map<Run, readonly string[]>();
  let slow: readonly string[] = [];
  let due: readonly string[] = [];
  let path = pathOf(course, runs, events);
  let clock = first;
  let ids = 0;
  let branch = 0;

  const request = (seedOf: number): Omit<TextRequest, "stop"> => ({
    course,
    layout,
    unit: path.unit,
    usual: path.usual,
    seed: seedOf,
    hidden: new Set(),
    slow,
    due,
    seen,
  });
  const stamp = () => {
    const day = new Date(clock).toISOString().slice(0, 10);
    return { id: String(ids++).padStart(9, "0"), at: clock, day, language, layout: keyboard };
  };

  function save(place: string, text: Text, strokes: readonly Stroke[], more: Partial<Score> = {}) {
    const { lines, glue } = text;
    const score = { ...scoreOf(lines.join(glue), "stop", strokes, glue), ...more };
    const run: Run = { ...stamp(), place, lines, glue, manner: "stop", score, grain: 1 };
    runs.push(run);
    seen.add(run);
    numbers.push(numbersOf(run, sort(run), strokes));
    kept.set(run.id, strokes);
    if (accuracyOf(score) < params.review.under) missed.set(run, pairsMissed(run, strokes));
    clock += (strokes.at(-1)?.at ?? 0) + BETWEEN;
    return run;
  }

  async function doStop(place: string, unit: Unit, stop: Stop, usual: number, because?: Run) {
    const time = tries.get(place) ?? 0;
    tries.set(place, time + 1);
    const wrong = because ? (missed.get(because) ?? []) : [];
    const sprint = stop.kind === "sprint";
    const today = new Date(clock).toISOString().slice(0, 10);
    due = dueOf(metIn(runs, recentOf(numbers, keyboard)), path.unit.known, today);
    const text = await textFor({
      ...request(time),
      unit,
      stop,
      // The clock ends a sprint, not its text.
      usual: sprint ? 5 * usual : usual,
      slow: [...new Set([...wrong, ...slow])].slice(0, MOST_PAIRS),
    });
    const strokes = hands.type(text.lines.join(text.glue), {
      nerves: stop.needed === undefined ? 1 : person.nerves,
      pause: stop.kind === "echo" ? 500 : 0,
      ...(sprint && { limit: stop.minutes * 60_000 }),
    });
    // What a game counts: letters on the beat, or words.
    const counted = stop.kind === "beat" ? Array.from(text.lines.join("")) : text.lines;
    const taken = counted.filter(() => random() < 0.94).length;
    const game = ["rain", "echo", "beat"].includes(stop.kind);
    const run = save(place, text, strokes, game ? { words: { all: counted.length, taken } } : {});
    typed.push({ run, text, unit, stop });
  }

  /** What there is to type now: the path, then a branch after the other. */
  function wayNow(): PathState | undefined {
    if (!path.finished) return path;
    for (; branch < branches.length; branch++) {
      const one = branches[branch];
      const way = one && branchPathOf(course, one, runs, events);
      if (way && !way.finished) return way;
    }
    return undefined;
  }

  async function next(way: PathState) {
    const { unit } = way;
    const section = course.sections.find(({ id }) => id === unit.group);
    const jump = [section, unit].find((one) => one && !tries.has(`skip:${one.id}`));
    if (person.skips && !path.finished && jump) {
      const place = `skip:${jump.id}`;
      await doStop(place, findStop(course, place)?.unit ?? unit, skipOf(jump), way.usual);
      return;
    }
    const now: StopState | undefined = way.stopsOf(unit)[way.at];
    if (!now) throw new Error(`nothing to do in ${unit.id}`);
    await doStop(now.place, unit, now.stop, way.usual, now.because);
  }

  /** Whoever finishes a section takes its hard challenge, once. */
  async function closeSections(day: number) {
    for (const { id, units } of course.sections) {
      if (over.has(id) || units.some((unit) => path.stateOf(unit) !== "done")) continue;
      over.set(id, day);
      const hard = findStop(course, `hard:${id}`);
      if (hard) await doStop(`hard:${id}`, hard.unit, hard.stop, path.usual);
    }
  }

  async function testNow(nerves: number): Promise<Score> {
    const { seconds } = params.exam;
    const { lines } = await textForTest({
      ...request(ids),
      language,
      of: "sentences",
      length: { seconds },
      seed: below(random, 1e9),
    });
    const text = lines.join(" ");
    const mood = { manner: "flow", limit: seconds * 1000, nerves } as const;
    return scoreOf(text, "flow", hands.type(text, mood));
  }

  async function takeExams(number: number, today: string) {
    const { placement, next: wanted } = rankOf(exams, language, keyboard, today);
    const passage = wanted?.passage ?? false;
    // Three for a place, on three days. Then one a week, or the three of a passage.
    const seldom = person.minutes.filter(Boolean).length < 3;
    if (placement === 0 && number % 7 !== 6 && !seldom) return;
    const count = placement === 0 && passage ? params.exam.window : 1;
    for (let time = 0; time < count; time++) {
      const score = await testNow(person.nerves);
      clock += params.exam.seconds * 1000 + BETWEEN;
      exams.push({ ...stamp(), speed: speedOf(score), accuracy: accuracyOf(score), passage });
    }
  }

  /** At the end of a season: nine more tests say how fast they really are. */
  async function judge(lastDay: string) {
    const { standing } = rankOf(exams, language, keyboard, lastDay);
    if (!standing) return;
    let sum = 0;
    for (let time = 0; time < 9; time++) sum += speedOf(await testNow(1));
    const real = STANDINGS.findLastIndex((one) => sum / 9 >= speedAt(one) * LETTERS_IN_A_WORD);
    const given = STANDINGS.findIndex(
      (one) => one.rank === standing.rank && one.division === standing.division,
    );
    misjudged.push(given - real);
  }

  /** The cheapest thing that they can have, one a day. */
  function shop(number: number, today: string) {
    const streak = streakOf(runs, events, today);
    const rank = rankOf(exams, language, keyboard, today);
    const wallet = walletOf(runs, events, winsOf(levelOf(earned.at(-1) ?? 0), streak, [rank]));
    const [wish] = ITEMS.filter((item) => !obstacleTo(item, wallet, streak, today)).toSorted(
      (a, b) => (a.price ?? 0) - (b.price ?? 0),
    );
    if (!wish?.price) return;
    const { id, at, day } = stamp();
    events.push({ id, at, day, kind: "buy", data: { item: wish.id, price: wish.price } });
    bought.push({ day: number, price: wish.price });
  }

  for (let number = 0; number < days; number++) {
    const today = addDays(from, number);
    const yesterday = addDays(today, -1);
    if (number > 0 && seasonOf(today).id !== seasonOf(yesterday).id) await judge(yesterday);
    clock = first + number * DAY;
    hands.today = number;
    const minutes = person.minutes[number % 7] ?? 0;
    if (minutes > 0 && 100 * random() >= person.away) {
      const morning = clock;
      const left = () => clock - morning < (minutes - 1) * 60_000;
      const all = slowPairs(timesOf(recentOf(numbers, keyboard), hand));
      slow = all.filter((pair) => !isLeft(pair, turnOf(today))).slice(0, MOST_PAIRS);
      hands.trained = new Set(slow);
      const { repair } = streakOf(runs, events, today);
      if (repair && repair.days > 2 && minutes >= params.streak.repairMinutes) {
        const text = await textForRepair(request(number));
        save(`repair:${repair.day}`, text, hands.type(text.lines.join(" ")));
      }
      if (over.has(`${language}.words`)) await takeExams(number, today);
      while (left()) {
        const way = wayNow();
        if (!way) break;
        await next(way);
        path = pathOf(course, runs, events);
        await closeSections(number);
      }
      earned.push(earnedOf(runs));
      shop(number, today);
    } else earned.push(earned.at(-1) ?? 0);
  }
  const left = { runs, strokes: kept, numbers, events, typed, exams };
  return { person, path, ...left, over, tries, earned, bought, misjudged };
}
