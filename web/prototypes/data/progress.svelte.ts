/** Where somebody is on the path. It starts from a simulated learner and goes on with what is typed here. */
import { type Stop, UNITS } from "./course";
import { type Level, levelOf, nextStanding, speedOf, type Standing, STANDINGS } from "./ranks";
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
  /** Keystrokes a minute, as a rule, and on the first day. */
  readonly usual: number;
  readonly began?: number;
  readonly advice?: string;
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
    began: 30,
    advice: "L’ultima volta hai perso 8 secondi ogni minuto a correggere: parti un po’ più piano.",
  },
  challenge: {
    unit: 5,
    stop: 5,
    points: 13_120,
    days: [0, 2, 3],
    today: 4,
    standing: { rank: 0, division: 2 },
    usual: 68,
    began: 30,
  },
  finished: {
    unit: UNITS.length - 1,
    stop: 1,
    points: 172_900,
    days: [0, 1, 3],
    today: 4,
    standing: { rank: 3, division: 0 },
    usual: 200,
    began: 40,
  },
};

/** Days of practice to reach in a week. */
export const GOAL = 4;

/** One of the three things that a stop asks for. Each is worth a star. */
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
  /** Days of practice of this week, when this is the first stop of today. */
  readonly days?: number;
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

/** Five keystrokes are a word, everywhere in the world. */
export const inWords = (keystrokes: number) => Math.round(keystrokes / 5);

/** With the letters counted one by one: they are the points too. */
function precision({ accuracy, points, typed }: Score): Mark {
  const won = accuracy >= PRECISE;
  const right = `${points} lettere giuste su\u00a0${typed}`;
  const needed = Math.ceil((PRECISE * typed) / 100);
  const missing = typed > 0 ? `${right}, ne\u00a0servono\u00a0${needed}` : "nessuna lettera";
  return { name: "Precisione", won, detail: won ? right : missing };
}

/** To reach the end, to be precise, to be as fast as usual. The first time there is no usual. */
function marksFor(score: Score, usual?: number): Mark[] {
  const { words } = score;
  const speed = inWords(score.speed);
  const rule = usual === undefined ? 0 : inWords(usual);
  return [
    // In the rain the end comes by itself.
    { name: "Traguardo", won: score.typed > 0, detail: "fino in\u00a0fondo" },
    precision(score),
    words
      ? {
          name: "Presa",
          won: words.taken >= DRY * words.all,
          detail: `${words.taken} parole prese su ${words.all}`,
        }
      : {
          name: "Velocità",
          won: speed >= rule,
          detail: `${speed} parole al minuto, ${rule > 0 ? `di\u00a0solito\u00a0${rule}` : "la\u00a0tua\u00a0prima misura"}`,
        },
  ];
}

const lasting = ({ time }: Stop) => `dura ${time}`;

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
  /** The speed of the first day, once there is one. */
  began = $state<number>();
  /** What the last stop has taught, for the next one. */
  advice = $state("");
  /** Marks won here, by unit and stop. */
  #won = $state.raw<ReadonlyMap<string, number>>(new Map());

  constructor(stage: Stage) {
    this.reset(stage);
  }

  reset(stage: Stage): void {
    const { unit, stop, points, days, today, standing, usual, began, advice = "" } = STARTS[stage];
    Object.assign(this, { unit, stop, points, days, today, standing, usual, began, advice });
    this.#won = new Map();
  }

  readonly level = $derived(levelOf(this.points));

  /** The next rank to win. The last one has nothing after it. */
  readonly goal = $derived(this.standing ? nextStanding(this.standing) : STANDINGS[0]);

  /** A test needs a text never seen before: there are enough after the first challenge. */
  readonly testable = $derived(this.unit > 0 && this.goal !== undefined);

  marksOf(unit: number, stop: number): number {
    return this.#won.get(`${unit}.${stop}`) ?? past(unit, stop);
  }

  #practise(score: Score): Pick<Arrival, "before" | "after" | "days"> {
    const before = this.level;
    const opening = this.points === 0;
    this.points += score.points;
    // In the rain the speed is that of the words, not of the hands.
    if (!score.words) {
      this.began ??= score.speed;
      this.usual = opening ? score.speed : Math.round((2 * this.usual + score.speed) / 3);
      this.advice = score.advice;
    }
    if (this.days.includes(this.today)) return { before, after: this.level };
    this.days = [...this.days, this.today];
    return { before, after: this.level, days: this.days.length };
  }

  /**
   * Takes in a test. The first says where somebody starts from, the others give the next rank.
   * One is enough here; in the real thing, two of the last three.
   */
  attempt(stop: Stop, score: Score): Arrival {
    const { standing } = this;
    const reached = STANDINGS.findLast((one) => speedOf(one) <= inWords(score.speed));
    const goal = standing ? this.goal : reached;
    const needed = goal ? speedOf(goal) : 0;
    const speed = inWords(score.speed);
    const fast = speed >= needed;
    const marks = [
      precision(score),
      {
        name: "Velocità",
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
        ? { name: "Velocità", detail: "guarda dove sei adesso" }
        : { name: stop.name, detail: lasting(stop) },
      ...(promoted && { promoted }),
    };
  }

  /** Where the path goes on. After the last stop of all, another pair. */
  #ahead(): Arrival["next"] {
    const stop = UNITS[this.unit]?.stops[this.stop];
    return stop
      ? { name: `Poi ${stop.name}`, detail: lasting(stop) }
      : { name: "Poi un’altra coppia", detail: "la scelgono i tuoi tempi" };
  }

  /** Takes in what was typed at a stop, and moves on. */
  arrive(unit: number, stop: number, score: Score): Arrival {
    const current = UNITS[unit]?.stops[stop];
    if (!current) throw new Error(`No stop ${stop} in unit ${unit}`);
    const marks = marksFor(score, this.points > 0 ? this.usual : undefined);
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
    const next = missed ? { name: current.name, detail: lasting(current) } : this.#ahead();
    return { stop: current, score, marks, ...levels, missed, next, ...(opened && { opened }) };
  }
}
