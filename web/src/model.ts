/** The data that travels between the parts of the app. docs/architecture.md says what it means. */

/** What a mistake does: the ball stops, the text goes on, or the word starts again. */
export type Manner = "stop" | "flow" | "word";

/** Backspace, in a key log. */
export const ERASE = "\b";
/** Backspace with Ctrl, or with Option: a whole word. */
export const ERASE_WORD = "\u007F";

/** One key press. */
export interface Stroke {
  /** The character that it typed, or one of the two above. */
  readonly key: string;
  /** Milliseconds from the first press of the run. */
  readonly at: number;
  /** Milliseconds that the key stayed down, or 0 when nobody knows. */
  readonly hold: number;
}

export interface Score {
  /** Version of the rules that worked it out. */
  readonly version: 1;
  /** Letters met, spaces too. */
  readonly typed: number;
  /** Letters right at the first strike. */
  readonly right: number;
  /** Letters right in the end. */
  readonly kept: number;
  /** Milliseconds from the first press to the last. A pause counts five seconds at most. */
  readonly time: number;
  /**
   * Only in the games: the words of the rain that did not touch the ground, those of the echo that
   * were remembered, the letters of the beat that were on time.
   */
  readonly words?: { readonly taken: number; readonly all: number };
}

/** What stands between two lines: typed in prose and in code, not in the rain. */
export type Glue = " " | "\n" | "";

/** What somebody typed in one go. It never changes. */
export interface Run {
  /** UUID version 7, in lower case. */
  readonly id: string;
  /** Unix time of the first press, in milliseconds. */
  readonly at: number;
  /** The local day, such as `2026-12-25`. */
  readonly day: string;
  /** Where it was typed, such as `stop:it.fj.3`. */
  readonly place: string;
  /** Code of the language typed. */
  readonly language: string;
  /** Id of the keyboard. */
  readonly layout: string;
  readonly lines: readonly string[];
  readonly glue: Glue;
  readonly manner: Manner;
  readonly score: Score;
  /** Precision of the clock, in milliseconds. */
  readonly grain: number;
  /** The packed key log in Base64, or nothing once it has been erased. */
  readonly keys?: string;
}

/** A fact that is not typing. It never changes. */
export type Event = {
  /** UUID version 7, in lower case. */
  readonly id: string;
  readonly at: number;
  readonly day: string;
} & (
  | { readonly kind: "buy"; readonly data: { readonly item: string; readonly price: number } }
  /** Where the first test, or the person, put the beginning of a path. */
  | { readonly kind: "start"; readonly data: { readonly language: string; readonly unit: string } }
  /**
   * A text of one's own. `body` is packed like a key log, and only the store has it. The same `id`
   * again, without a body, is a new name.
   */
  | {
      readonly kind: "text";
      readonly data: {
        readonly id: string;
        readonly title: string;
        readonly author: string;
        readonly body?: string;
      };
    }
  /** That text is gone, from every device. */
  | { readonly kind: "drop"; readonly data: { readonly id: string } }
  /** Key logs older than `before` are gone. */
  | { readonly kind: "erase"; readonly data: { readonly before: number } }
  /** Everything older than `before` is gone. */
  | { readonly kind: "reset"; readonly data: { readonly before: number } }
);

/** An official test, judged by the server. */
export interface Exam {
  readonly id: string;
  readonly at: number;
  readonly day: string;
  readonly language: string;
  readonly layout: string;
  /** Letters a minute, right in the end. */
  readonly speed: number;
  /** Letters right at the first strike, out of 100, rounded down. */
  readonly accuracy: number;
  /** One of the texts that open the next rank. */
  readonly passage: boolean;
}

/** Everything that a person can choose. */
export interface Settings {
  /** Language of the interface, or nothing for the one of the browser. */
  locale: string;
  /** Language to type, and keyboard to type it on. */
  language: string;
  layout: string;
  /** How the path looks. */
  path: "steps" | "road";
  /** What a mistake does in lessons. */
  manner: Manner;
  theme: "auto" | "light" | "dark";
  /** Size of the text to type, from the default one. */
  size: number;
  /** The fingers that are not used, from the left little finger, 0, to the right one, 9. */
  fingers: readonly number[];
  /** When the hands show the finger to use. */
  hands: "always" | "new" | "never";
  /** What is counted while somebody types: words right in a row, their speed, or nothing. */
  count: "row" | "speed" | "none";
  motion: "auto" | "less";
  /** Words or letters a minute. */
  unit: "words" | "letters";
  /** What makes a sound. */
  sounds: { mistake: boolean; end: boolean; keys: boolean };
  /** How loud they are. */
  volume: "low" | "middle" | "high";
  /** The things worn, bought or won: ids of the shop. */
  ball: string;
  metronome: string;
  colours: string;
  voice: string;
  trail: string;
  party: string;
  typeface: string;
  title: string;
  plate: string;
  /** What was won and the shop has already shown. */
  shown: readonly string[];
  /** Takes part in the leaderboards. */
  boards: boolean;
  /** Can be challenged by name. */
  duels: boolean;
  /** The branch open now, by language. */
  branch: Record<string, string>;
  /** The language of code to type. */
  code: string;
  /** Digits from the row or from the keypad. */
  digits: "row" | "keypad";
  /** Whether half of the slow pairs is left without exercises, to see if they work. */
  compare: boolean;
  /** Which form the names of the levels take in Italian. */
  form: "feminine" | "masculine" | "neutral";
  /** Whether the level is on the screen. Points always are: they are money. */
  level: boolean;
  /** Has been told once to type like this outside the app too. */
  everyday: boolean;
}

export const DEFAULTS: Settings = {
  locale: "",
  language: "en",
  layout: "us",
  path: "steps",
  manner: "stop",
  theme: "auto",
  size: 1,
  fingers: [],
  hands: "new",
  count: "row",
  motion: "auto",
  unit: "words",
  sounds: { mistake: false, end: false, keys: false },
  volume: "middle",
  ball: "plain",
  metronome: "plain",
  colours: "plain",
  voice: "plain",
  trail: "plain",
  party: "plain",
  typeface: "plain",
  title: "",
  plate: "plain",
  shown: [],
  boards: false,
  duels: true,
  branch: {},
  code: "javascript",
  digits: "row",
  compare: true,
  form: "masculine",
  level: true,
  everyday: false,
};

/** The parts of a place: `stop:it.fj.3` is `["stop", "it", "fj", "3"]`. */
export function partsOf(place: string): readonly string[] {
  const [kind = "", rest = ""] = place.split(/:(.*)/su);
  return rest ? [kind, ...rest.split(".")] : [kind];
}

/** Letters right at the first strike, out of 100. Rounded down: 100 is a text without mistakes. */
export const accuracyOf = ({ right, typed }: Score): number =>
  typed > 0 ? Math.floor((100 * right) / typed) : 0;

/** Letters a minute, right in the end. */
export const speedOf = ({ kept, time }: Score): number =>
  time > 0 ? (kept * 60_000) / Math.max(time, 1000) : 0;

/** Five letters are a word, everywhere in the world. */
export const LETTERS_IN_A_WORD = 5;

/** A speed in letters a minute, as the number that somebody reads. Rounded down on every page: a
    test has one number, and a speed that is not enough never looks as if it was. */
export const figureOf = (speed: number, unit: Settings["unit"]): number =>
  Math.floor(unit === "words" ? speed / LETTERS_IN_A_WORD : speed);
