/** The path: sections, units, stops, and where somebody is. docs/architecture.md tells the rules. */
import type { Glue } from "../model";

/** A name in every language of the interface. The page falls back on English. */
export type Names = Readonly<Record<string, string>>;

/**
 * What there is to do at a stop.
 *
 * `keys`: only the new keys. `mix`: the new keys among the ones already known. `combos`: groups of
 * letters, rolls and alternations. `words`, `sentences`, `text`: real language. `review`: the
 * older letters. `sprint`: thirty seconds as fast as possible. `rain`, `echo`, `beat`: games.
 * `challenge`: it opens the next unit. `hard`: nobody has to win it, and it gives a pause.
 */
export type StopKind =
  | "keys"
  | "mix"
  | "combos"
  | "words"
  | "sentences"
  | "text"
  | "review"
  | "sprint"
  | "rain"
  | "echo"
  | "beat"
  | "challenge"
  | "hard";

export interface Stop {
  /** Such as `it.fj.3`. It never changes, whatever happens to the course. */
  readonly id: string;
  readonly kind: StopKind;
  /** How long it lasts for whoever types at their usual speed. */
  readonly minutes: number;
  /** Letters right at the first strike that it asks for, out of 100. Only challenges ask. */
  readonly needed?: number;
}

/** What a unit teaches: new keys, movements, words, sentences, marks and digits, whole texts. */
export type UnitKind = "keys" | "drill" | "words" | "sentences" | "marks" | "texts";

export interface Unit {
  /** Such as `it.fj`. */
  readonly id: string;
  /** From 1, along the whole path. In a branch, along the branch. */
  readonly number: number;
  readonly kind: UnitKind;
  /** Such as "F e J". */
  readonly names: Names;
  /** One sentence about what it is for, if its name does not say it. */
  readonly reason?: Names;
  /** The characters that it teaches, as they are typed. */
  readonly keys: readonly string[];
  /** Every character met so far, the new ones too. */
  readonly known: ReadonlySet<string>;
  readonly stops: readonly Stop[];
  /** Which texts it wants: `content/README.md` has the list. */
  readonly source?: string;
  /** The groups of letters of a unit about a movement. */
  readonly drill?: readonly string[];
  /** Id of its section, or of its branch. */
  readonly group: string;
}

export interface Section {
  /** Such as `it.home`. */
  readonly id: string;
  readonly names: Names;
  readonly units: readonly Unit[];
}

/** Where the path goes after its last unit. */
export interface Branch extends Section {
  readonly reason: Names;
  /** Branches that belong together, such as the programming languages. */
  readonly family?: { readonly id: string; readonly names: Names };
  /** It is a whole book, and it has no units: `it/pinocchio`. */
  readonly book?: string;
}

export interface Course {
  readonly language: string;
  readonly version: number;
  readonly sections: readonly Section[];
  /** All the units of the sections, in order. */
  readonly units: readonly Unit[];
  readonly branches: readonly Branch[];
}

export interface StopState {
  readonly stop: Stop;
  /** The place to write in its run: a review is not the stop that asked for it. */
  readonly place: string;
  readonly state: "done" | "now" | "later";
  /** The best result so far. */
  readonly stars: number;
  /** Added because an earlier stop went badly. */
  readonly review: boolean;
}

export interface PathState {
  readonly course: Course;
  /** Where the ball is. */
  readonly unit: Unit;
  /** The stop to do now, among `stopsOf(unit)`. */
  readonly at: number;
  /** The path is over: only the branches are left. */
  readonly finished: boolean;
  /** Letters a minute, as a rule: the typical speed of the latest runs. */
  readonly usual: number;
  /** Units jumped over with a challenge, or put behind by the first test. */
  readonly skipped: ReadonlySet<string>;
  readonly stopsOf: (unit: Unit) => readonly StopState[];
  readonly stateOf: (unit: Unit) => "done" | "now" | "later";
}

/** A text ready to be typed. */
export interface Text {
  readonly lines: readonly string[];
  readonly glue: Glue;
  /** Characters that the hands show at once, without waiting for a hesitation. */
  readonly fresh: string;
}

/** What one key types: alone, with Shift, with AltGr, with both. */
export type KeyValue = string | { readonly dead: string } | null;

export interface Layout {
  readonly id: string;
  readonly name: Names;
  readonly system: "windows" | "linux" | "mac" | "any";
  readonly shape: "iso" | "ansi";
  /** By `KeyboardEvent.code`. */
  readonly keys: Readonly<Record<string, readonly KeyValue[]>>;
  /** What a dead key gives together with the next one. */
  readonly dead: Readonly<Record<string, Readonly<Record<string, string>>>>;
}
