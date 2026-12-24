/** Where somebody is on the path. It starts from a simulated learner and goes on with what is typed here. */
import { type Kind, type Stop, UNITS } from "./course";
import { type Level, levelOf, nextStanding, speedOf, type Standing } from "./ranks";
import type { Score } from "./score";

export type Stage = "first" | "twentieth" | "challenge" | "finished";

interface Start {
  readonly unit: number;
  readonly stop: number;
  readonly points: number;
  /** Days of practice of this week, from Monday. */
  readonly days: readonly number[];
  readonly today: number;
  readonly standing?: Standing;
  /** Keystrokes a minute, as a rule. */
  readonly usual: number;
}

const STARTS: Record<Stage, Start> = {
  first: { unit: 0, stop: 0, points: 0, days: [], today: 0, usual: 40 },
  twentieth: {
    unit: 5,
    stop: 2,
    points: 11_680,
    days: [0, 2],
    today: 3,
    standing: { rank: 0, division: 2 },
    usual: 62,
  },
  challenge: {
    unit: 5,
    stop: 5,
    points: 13_120,
    days: [0, 2, 3],
    today: 4,
    standing: { rank: 0, division: 2 },
    usual: 68,
  },
  finished: {
    unit: UNITS.length - 1,
    stop: 1,
    points: 172_900,
    days: [0, 1, 3],
    today: 4,
    standing: { rank: 3, division: 0 },
    usual: 200,
  },
};

/** Days of practice to reach in a week. */
export const GOAL = 4;

/** One of the three things that a stop asks for. */
export interface Mark {
  readonly name: string;
  readonly won: boolean;
  readonly detail: string;
}

/** Everything that the end of a stop has to tell. */
export interface Arrival {
  readonly stop: Stop;
  readonly score: Score;
  readonly marks: readonly Mark[];
  readonly before: Level;
  readonly after: Level;
  /** What a won challenge has given, and the letters that come next. */
  readonly opened?: { readonly gain: string; readonly next: string };
  /** Where the space bar goes from here. */
  readonly next: { readonly name: string; readonly detail: string };
  /** The rank that a won test has given. */
  readonly promoted?: Standing;
  /** A challenge or a test has to be done again. */
  readonly missed: boolean;
}

export const PRECISE = 95;
const DRY = 0.9;

const whole = new Intl.NumberFormat("it-IT", { useGrouping: "always" });

/** Five keystrokes are a word, everywhere in the world. */
export const inWords = (keystrokes: number) => Math.round(keystrokes / 5);

function precision({ accuracy }: Score): Mark {
  const won = accuracy >= PRECISE;
  const right = `${accuracy} lettere giuste su 100`;
  return {
    name: "Precisa",
    won,
    detail: won ? right : `${right}, ne\u00a0servono\u00a0${PRECISE}`,
  };
}

/** To reach the end, to be precise, to be as fast as usual. */
function marksFor(kind: Kind, score: Score, usual: number): Mark[] {
  const { speed, words } = score;
  const end = kind === "sprint" ? "o secondo" : kind === "rain" ? "a goccia" : "a lettera";
  return [
    { name: "Completa", won: true, detail: `fino all’ultim${end}` },
    precision(score),
    words
      ? {
          name: "Asciutta",
          won: words.taken >= DRY * words.all,
          detail: `${words.taken} parole prese su ${words.all}`,
        }
      : {
          name: "Veloce",
          won: speed >= usual,
          detail: `${whole.format(speed)} battute al minuto, di\u00a0solito\u00a0${whole.format(usual)}`,
        },
  ];
}

/** Marks of the stops done before today: two or three, always the same. */
const past = (unit: number, stop: number) => ((unit * 7 + stop * 5) % 4 === 1 ? 2 : 3);

export class Progress {
  unit = $state(0);
  stop = $state(0);
  points = $state(0);
  days = $state.raw<readonly number[]>([]);
  today = $state(0);
  standing = $state.raw<Standing | undefined>();
  usual = $state(0);
  /** Marks won here, by unit and stop. */
  #won = $state.raw<ReadonlyMap<string, number>>(new Map());

  constructor(stage: Stage) {
    this.reset(stage);
  }

  reset(stage: Stage): void {
    const { unit, stop, points, days, today, standing, usual } = STARTS[stage];
    Object.assign(this, { unit, stop, points, days, today, standing, usual });
    this.#won = new Map();
  }

  readonly level = $derived(levelOf(this.points));

  /** The next rank to win. The last one has nothing after it. */
  readonly goal = $derived(this.standing ? nextStanding(this.standing) : { rank: 0, division: 0 });

  /** The letters met so far: the ones of the units behind, and of the stops done in this one. */
  readonly met: ReadonlySet<string> = $derived.by(() => {
    const done = UNITS[this.unit]?.stops.slice(0, this.stop) ?? [];
    const here = done.flatMap(({ fresh }) => Array.from(fresh));
    return new Set([...(UNITS[this.unit - 1]?.letters ?? []), ...here]);
  });

  /** The letters that this unit still has to open. */
  readonly learning: ReadonlySet<string> = $derived(
    new Set([...(UNITS[this.unit]?.letters ?? [])].filter((letter) => !this.met.has(letter))),
  );

  /** A test needs a text never seen before: there are enough after the first challenge. */
  readonly testable = $derived(this.unit > 0 && this.goal !== undefined);

  marksOf(unit: number, stop: number): number {
    return this.#won.get(`${unit}.${stop}`) ?? past(unit, stop);
  }

  #practise(score: Score): Pick<Arrival, "before" | "after"> {
    const before = this.level;
    this.points += score.points;
    // In the rain the speed is that of the words, not of the hands.
    if (!score.words) this.usual = Math.round((2 * this.usual + score.speed) / 3);
    if (!this.days.includes(this.today)) this.days = [...this.days, this.today];
    return { before, after: this.level };
  }

  /** Takes in a test. One is enough here; in the real thing, two of the last three. */
  attempt(stop: Stop, score: Score): Arrival {
    const { goal } = this;
    const needed = goal ? speedOf(goal) : 0;
    const speed = inWords(score.speed);
    const fast = speed >= needed;
    const marks = [
      precision(score),
      {
        name: "Veloce",
        won: fast,
        detail: fast
          ? `${speed} parole al minuto`
          : `${speed} parole al minuto, ne\u00a0servono\u00a0${needed}`,
      },
    ];
    const promoted = marks.every(({ won }) => won) ? goal : undefined;
    if (promoted) this.standing = promoted;
    return {
      stop,
      score,
      marks,
      ...this.#practise(score),
      missed: !promoted,
      next: promoted
        ? { name: "Gradi", detail: "guarda quanto sei salito" }
        : { name: stop.name, detail: stop.time },
      ...(promoted && { promoted }),
    };
  }

  /** Where the path goes on. After the last stop of all, another pair. */
  #ahead(): Arrival["next"] {
    const stop = UNITS[this.unit]?.stops[this.stop];
    return stop
      ? { name: stop.name, detail: `prossima tappa, ${stop.time.replaceAll(" ", "\u00a0")}` }
      : { name: "Un’altra coppia", detail: "la scelgono i tuoi tempi" };
  }

  /** Takes in what was typed at a stop, and moves on. */
  arrive(unit: number, stop: number, score: Score): Arrival {
    const current = UNITS[unit]?.stops[stop];
    if (!current) throw new Error(`No stop ${stop} in unit ${unit}`);
    const marks = marksFor(current.kind, score, this.usual);
    const missed = current.kind === "challenge" && score.accuracy < PRECISE;
    const levels = this.#practise(score);
    if (!missed) {
      const { length: won } = marks.filter((mark) => mark.won);
      this.#won = new Map([...this.#won, [`${unit}.${stop}`, won]]);
    }
    const here = unit === this.unit && stop === this.stop;
    const last = stop === (UNITS[unit]?.stops.length ?? 0) - 1;
    const door = here && last && !missed ? UNITS[unit + 1] : undefined;
    if (here && !missed) {
      if (!last) this.stop += 1;
      else if (door) [this.unit, this.stop] = [unit + 1, 0];
    }
    const opened = door && { gain: UNITS[unit]?.gain ?? "", next: door.title };
    const next = missed ? { name: current.name, detail: current.time } : this.#ahead();
    return { stop: current, score, marks, ...levels, missed, next, ...(opened && { opened }) };
  }
}
