/**
 * What the pages read, and the few things that they can ask for.
 *
 * It holds the facts, and everything else is worked out from them by the pure parts. Pages never
 * talk to the store, and never keep a copy of what is here.
 */
import type { Info } from "../api/generated/Info";
import type { Item, Level, RankState, Streak, Wallet } from "../game/types";
import type { Marks } from "../learn/path";
import type { Course, Layout, PathState, Unit } from "../learn/types";
import {
  DEFAULTS,
  type Event,
  type Exam,
  type Glue,
  type Manner,
  type Run,
  type Settings,
  type Stroke,
} from "../model";

/** What a page knows about a text that has just been typed. */
export interface Typed {
  readonly place: string;
  readonly lines: readonly string[];
  readonly glue: Glue;
  readonly manner: Manner;
  readonly strokes: readonly Stroke[];
  /** Unix time of the first press. */
  readonly at: number;
  /** Only in the rain. */
  readonly words?: { readonly taken: number; readonly all: number };
}

/** What a run has changed: everything that the end of a stop has to tell. */
export interface Outcome {
  readonly run: Run;
  /** Points given by this run. */
  readonly points: number;
  readonly before: Level;
  readonly after: Level;
  readonly streak: Streak;
  /** Today counts from now on. */
  readonly firstToday: boolean;
  /** Only for the stops of a path. */
  readonly marks?: Marks;
  /** Letters a minute, as a rule, before this run. */
  readonly usual: number;
  /** Only for what can be missed: a challenge, a hard one, an official test. */
  readonly passed?: boolean;
  /** The unit that a won challenge has opened. */
  readonly opened?: Unit;
  /** A pause for the streak was won. */
  readonly pause: boolean;
  /** Ids of the things that came with this run. */
  readonly won: readonly string[];
}

class App {
  /** The answer of the server, or the last one that this browser remembers. */
  info = $state.raw<Info>();
  /** The server answered the last time that it was asked. */
  online = $state(true);
  /** Facts and settings have been read: pages can be shown. */
  ready = $state(false);
  /** Facts still to be sent. */
  waiting = $state(0);

  settings = $state.raw<Readonly<Settings>>(DEFAULTS);
  runs = $state.raw<readonly Run[]>([]);
  events = $state.raw<readonly Event[]>([]);
  exams = $state.raw<readonly Exam[]>([]);
  /** The local day. It changes at midnight, and when the computer wakes up. */
  today = $state("2026-01-01");

  /** Those of the language and of the keyboard chosen, once they are here. */
  course = $state.raw<Course>();
  layout = $state.raw<Layout>();

  /** Reads what this browser has, then asks the server. */
  open(): Promise<void> {
    this.ready = true;
    return Promise.resolve();
  }

  get path(): PathState | undefined {
    throw new Error("not written yet");
  }

  get wallet(): Wallet {
    throw new Error("not written yet");
  }

  get level(): Level {
    throw new Error("not written yet");
  }

  get streak(): Streak {
    throw new Error("not written yet");
  }

  /** For the language and the keyboard chosen. */
  get rank(): RankState {
    throw new Error("not written yet");
  }

  set<Key extends keyof Settings>(key: Key, value: Settings[Key]): void {
    this.settings = { ...this.settings, [key]: value };
  }

  /** Keeps a run, sends it, and says what it has changed. */
  finish(typed: Typed): Promise<Outcome> {
    throw new Error(`not written yet: ${typed.place}`);
  }

  /** False when there are not enough points. */
  buy(item: Item): Promise<boolean> {
    throw new Error(`not written yet: ${item.id}`);
  }

  /** Puts the beginning of the path of the chosen language at a unit. */
  startAt(unit: string): Promise<void> {
    throw new Error(`not written yet: ${unit}`);
  }

  /** Erases the key logs of the runs before a time, or everything. */
  erase(what: "keys" | "everything", before: number): Promise<void> {
    throw new Error(`not written yet: ${what} ${before}`);
  }

  strokes(run: string): Promise<readonly Stroke[]> {
    throw new Error(`not written yet: ${run}`);
  }

  sync(): Promise<void> {
    return Promise.resolve();
  }

  /** After signing in or out: other facts, from the beginning. */
  change(info: Info): Promise<void> {
    this.info = info;
    return Promise.resolve();
  }
}

export const app = new App();
