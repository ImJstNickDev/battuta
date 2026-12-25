/** What the game gives back for the typing. docs/architecture.md tells the rules. */

export interface Level {
  /** From 0 to 100. */
  readonly number: number;
  /** Key of its name: `novice`, `apprentice`, … */
  readonly name: string;
  /** Points still missing for the next one. */
  readonly missing: number;
  /** How much of the way to the next one is done, from 0 to 1. */
  readonly share: number;
  /** Key of the name that comes with the next one, when it changes. */
  readonly opens?: string;
}

export interface Wallet {
  /** All the points ever earned: they decide the level. */
  readonly earned: number;
  readonly spent: number;
  readonly balance: number;
  /** Ids of the things bought or won. */
  readonly owned: ReadonlySet<string>;
}

export type DayState = "done" | "paused" | "repaired" | "missed" | "today" | "later";

export interface Streak {
  /** Days in a row, today included once it counts. */
  readonly days: number;
  readonly longest: number;
  /** Today counts already. */
  readonly today: boolean;
  /** Pauses put aside. */
  readonly pauses: number;
  /** The seven days of this week, from Monday. */
  readonly week: readonly { readonly day: string; readonly state: DayState }[];
  /** The missed day that a long exercise can still save, only today. */
  readonly repair?: { readonly day: string; readonly days: number };
}

/** A place among the ranks: the rank, from 0, and its division, from 0 (called 1) to 2 (called 3). */
export interface Standing {
  readonly rank: number;
  readonly division: number;
}

export interface Season {
  /** Year and quarter, such as `2027-1`. */
  readonly id: string;
  /** First and last day. */
  readonly from: string;
  readonly to: string;
}

export interface RankState {
  readonly season: Season;
  /** Nothing until the first three tests of the season are done. */
  readonly standing?: Standing;
  /** Tests still missing to be placed. */
  readonly placement: number;
  /** What comes next, and what it takes. The last rank has nothing after it. */
  readonly next?: {
    readonly standing: Standing;
    /** Words a minute. */
    readonly speed: number;
    /** It opens a rank: two texts out of three, counted from nothing. */
    readonly passage: boolean;
    /** How the latest tests that still count went, the last one at the end. */
    readonly tries: readonly boolean[];
  };
  /** The best standing of every season before this one, the latest first. */
  readonly past: readonly { readonly season: string; readonly standing: Standing }[];
}

/** Where a thing of the shop is worn. The names are those of the settings. */
export type Slot =
  | "ball"
  | "metronome"
  | "colours"
  | "voice"
  | "trail"
  | "party"
  | "typeface"
  | "title"
  | "plate"
  | "pause";

export interface Item {
  /** Such as `ball.lemon`. */
  readonly id: string;
  readonly slot: Slot;
  /** Points, or nothing when it can only be won. */
  readonly price?: number;
  /** On sale only in this quarter of the year, from 1 to 4. */
  readonly quarter?: number;
  /** What wins it, for the ones without a price. */
  readonly won?:
    | { readonly by: "rank"; readonly rank: number }
    | { readonly by: "streak"; readonly days: number }
    | { readonly by: "level"; readonly level: number };
}
