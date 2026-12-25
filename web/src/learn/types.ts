/** The path: sections, units, stops, and where somebody is. docs/architecture.md tells the rules. */
import type { Glue, Run } from "../model";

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
  /**
   * Such as `it.fj.3`, or `it.fj.challenge` for the challenge of a unit and `it.home` for the hard
   * one of a section. It never changes, whatever happens to the course.
   */
  readonly id: string;
  readonly kind: StopKind;
  /** How long it lasts for whoever types at their usual speed. */
  readonly minutes: number;
  /** Letters right at the first strike that it asks for, out of 100. Only challenges ask, `hard` too. */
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
  /** Its names where the keyboard lacks some characters that it is about. `courseFor` uses them. */
  readonly without?: Names;
  /** One sentence about what it is for, if its name does not say it. */
  readonly reason?: Names;
  /** Its names and its reason for whoever types with one hand. `courseFor` uses them. */
  readonly alone?: { readonly names: Names; readonly reason?: Names };
  /** The characters that it teaches, as they are typed. */
  readonly keys: readonly string[];
  /** Every character met so far, the new ones too. The space is always there, and not in it. */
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
  /** Only what its name does not say. */
  readonly reason?: Names;
  /** Branches that belong together, such as the programming languages. */
  readonly family?: { readonly id: string; readonly names: Names };
  /** It is a whole book, and it has no units: `it/pinocchio`. */
  readonly book?: string;
}

export interface Course {
  readonly language: string;
  /** The keys that the first rows teach for their place. `courseFor` reads them. */
  readonly places?: Readonly<Record<string, string>>;
  /** Units that the keyboard in use cannot have, each with the one that comes after it. */
  readonly instead?: Readonly<Record<string, string>>;
  readonly sections: readonly Section[];
  /** All the units of the sections, in order. */
  readonly units: readonly Unit[];
  readonly branches: readonly Branch[];
}

export interface StopState {
  readonly stop: Stop;
  /** The place to write in its run: a review is not the stop that asked for it. */
  readonly place: string;
  /** In a unit that is over, only a `hard` stop that nobody has won yet is still `now`. */
  readonly state: "done" | "now" | "later";
  /** The best result so far. */
  readonly stars: number;
  /** Added because an earlier stop went badly. */
  readonly review: boolean;
  /** The run that went badly: a review is made of what was wrong in it. */
  readonly because?: Run;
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
  /** Characters that were not typed for a long time: the text begins with them. */
  readonly back?: readonly string[];
  /** What each line is for, in every language of the interface: only for the commands. */
  readonly notes?: readonly Names[];
}

/** What one key types: alone, with Shift, with AltGr, with both. */
export type KeyValue = string | { readonly dead: string } | null;

export interface Layout {
  readonly id: string;
  readonly name: Names;
  readonly system: "windows" | "linux" | "mac" | "any";
  /** For a browser in one of these languages, in small letters, it is the first guess. */
  readonly suggest?: readonly string[];
  readonly shape: "iso" | "ansi";
  /** By `KeyboardEvent.code`. */
  readonly keys: Readonly<Record<string, readonly KeyValue[]>>;
  /** What a dead key gives together with the next one. */
  readonly dead: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** The fingers that this person does not use, as in the settings. No file has it. */
  readonly out?: readonly number[];
}
