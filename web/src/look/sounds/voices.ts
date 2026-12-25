/**
 * What the keys, the mistakes and the ends sound like. The names are those of the settings.
 *
 * A voice has several strikes for the letters, from low to high: neighbours are close to each
 * other, and never equal. All of them are as loud as each other for the ear, whatever the voice.
 */
import { brush, hold, made, RATE, ring, type Samples } from "./synth";

type Draw = (out: Samples) => void;

export interface Voice {
  /** Seconds that the longest of its sounds takes. */
  readonly seconds: number;
  /** How far each strike goes from its height, by chance: 0.01 is one part in a hundred. */
  readonly loose: number;
  readonly letters: readonly Draw[];
  readonly spaces: readonly Draw[];
  /** The last letter of a line, when it has a sound of its own. */
  readonly line?: Draw;
}

/** Energy of a strike: typed at 60 words a minute, it stays 28 LUFS below full scale. */
export const STRIKE = 3.7e-4;

/** Semitones from the A of the tuning fork. */
const note = (semitones: number) => 440 * 2 ** (semitones / 12);

const each = (heights: readonly number[], draw: (height: number, index: number) => Draw) =>
  heights.map(draw);

/** The wooden box of a metronome: dry, there and gone. */
const tick =
  (hertz: number, seed: number): Draw =>
  (out) => {
    brush(out, { hertz: hertz * 1.9, width: 1500, fade: 0.012, gain: 1.6, seed });
    ring(out, { hertz, fade: 0.035 });
    ring(out, { hertz: hertz * 1.63, fade: 0.018, gain: 0.5 });
  };

/** A hollow block: the hole sings, the wood only touches. */
const knock =
  (hertz: number, seed: number): Draw =>
  (out) => {
    brush(out, { hertz: hertz * 3.2, width: 900, fade: 0.012, gain: 0.5, seed });
    ring(out, { hertz, fade: 0.11, rise: 0.001 });
    ring(out, { hertz: hertz * 2.42, fade: 0.04, gain: 0.28 });
  };

/** The bubble below a drop closes, and its note rises. */
const drop =
  (hertz: number, at = 0): Draw =>
  (out) => {
    hold(out, { at, hertz, to: hertz * 2.1, length: 0.055, rise: 0.003, fall: 0.045 });
    hold(out, {
      at: at + 0.03,
      hertz: hertz * 2.3,
      to: hertz * 3,
      length: 0.03,
      fall: 0.025,
      gain: 0.25,
    });
  };

/** Steel on paper, on a hard roller, and the lever that falls back. */
const bar =
  (hertz: number, seed: number): Draw =>
  (out) => {
    brush(out, { hertz, width: 2200, fade: 0.018, gain: 2.4, seed });
    brush(out, { hertz: hertz * 0.36, width: 500, fade: 0.04, gain: 1.6, seed: seed + 20 });
    ring(out, { hertz: 185, fade: 0.06, gain: 0.35 });
    ring(out, { hertz: hertz * 1.31, fade: 0.03, gain: 0.12 });
    brush(out, {
      at: 0.042,
      hertz: hertz * 0.8,
      width: 1500,
      fade: 0.014,
      gain: 0.6,
      seed: seed + 40,
    });
  };

/** The note of a telegraph set, round enough to live with. */
const beep =
  (length: number): Draw =>
  (out) => {
    hold(out, { hertz: 660, length });
    hold(out, { hertz: 1980, length, gain: 0.07 });
  };

/** A bar of rosewood with its tube below: the second note is two octaves up, and short. */
const mallet =
  (hertz: number): Draw =>
  (out) => {
    ring(out, { hertz, fade: 0.42, rise: 0.0015 });
    ring(out, { hertz: hertz * 3.98, fade: 0.09, gain: 0.3 });
    ring(out, { hertz: hertz * 9.7, fade: 0.025, gain: 0.08 });
  };

/** Wings that rub: a few very short strokes of the same high note. */
const chirp =
  (hertz: number, strokes: number, pause = 0.019): Draw =>
  (out) => {
    for (let stroke = 0; stroke < strokes; stroke++) {
      const gain = 0.7 + 0.3 * (stroke / (strokes - 1));
      const shape = { at: stroke * pause, length: 0.0125, rise: 0.004, fall: 0.007, gain };
      hold(out, { ...shape, hertz, to: hertz * 0.97 });
    }
  };

/** A string pulled at a fifth of its length: the fifth harmonic is missing, the high ones go first. */
const string =
  (hertz: number): Draw =>
  (out) => {
    for (let harmonic = 1; harmonic <= 9; harmonic++) {
      const gain = Math.sin((harmonic * Math.PI) / 5) / harmonic ** 1.35;
      const fade = (1.5 * (440 / hertz) ** 0.4) / harmonic ** 0.75;
      ring(out, { hertz: hertz * harmonic * (1 + 0.00025 * harmonic ** 2), fade, gain });
    }
  };

/** A small bell: five notes that are not quite in tune with each other, the lowest stays. */
const bell =
  (hertz: number, long = 0.9): Draw =>
  (out) => {
    ring(out, { hertz, fade: long, gain: 0.5 });
    ring(out, { hertz: hertz * 1.003, fade: long * 0.8, gain: 0.3 });
    ring(out, { hertz: hertz * 2.01, fade: long * 0.3, gain: 0.45 });
    ring(out, { hertz: hertz * 2.76, fade: long * 0.14, gain: 0.35 });
    ring(out, { hertz: hertz * 4.07, fade: long * 0.06, gain: 0.2 });
  };

/** Three square waves an octave apart, with the edge taken off. */
const pipes =
  (hertz: number, length = 0.085): Draw =>
  (out) => {
    for (const octave of [1, 2, 4]) {
      for (const odd of [1, 3, 5, 7]) {
        const gain = 1 / (octave * odd * (1 + (hertz * octave * odd) / 3500));
        hold(out, { hertz: hertz * octave * odd, length, rise: 0.003, fall: 0.035, gain });
      }
    }
  };

/** Whatever has notes stays on five of them, C D E G A: the phrases at the end are in C too. */
export const VOICES: Readonly<Record<string, Voice>> = {
  plain: {
    seconds: 0.06,
    loose: 0.03,
    letters: each([1500, 1560, 1610, 1670, 1720, 1790], tick),
    spaces: each([1010, 1050], tick),
  },
  "voice.wood": {
    seconds: 0.15,
    loose: 0.02,
    letters: each([510, 685, 525, 700, 500, 670, 535, 710], knock),
    spaces: each([330, 345], knock),
  },
  "voice.drops": {
    seconds: 0.13,
    loose: 0.04,
    letters: each([470, 520, 575, 630, 700, 770, 850], (hertz) => drop(hertz)),
    spaces: each([330, 370], (hertz) => (out) => {
      drop(hertz)(out);
      drop(hertz * 1.5, 0.055)(out);
    }),
  },
  "voice.typewriter": {
    seconds: 0.09,
    loose: 0.05,
    letters: each([2600, 2750, 2850, 3000, 3100, 3250], bar),
    spaces: each([1300, 1380], bar),
    line: (out) => {
      bar(2800, 7)(out);
      bell(2090, 1.1)(out);
    },
  },
  "voice.telegraph": {
    seconds: 0.16,
    loose: 0.003,
    letters: each([0.05, 0.054, 0.058, 0.062, 0.066], beep),
    spaces: each([0.145, 0.15], beep),
  },
  "voice.marimba": {
    seconds: 0.45,
    loose: 0.003,
    letters: each([-9, -7, -5, -2, 0, 3, 5, 7, 10], (height) => mallet(note(height))),
    spaces: each([-21, -14], (height) => mallet(note(height))),
  },
  "voice.crickets": {
    seconds: 0.09,
    loose: 0.015,
    letters: each([3900, 3980, 4060, 4150, 4240, 4330], (hertz, index) =>
      chirp(hertz, 2 + (index % 2)),
    ),
    spaces: each([3150, 3220], (hertz) => chirp(hertz, 3, 0.027)),
  },
  "voice.harp": {
    seconds: 1,
    loose: 0.002,
    letters: each([-9, -7, -5, -2, 0, 3, 5, 7, 10, 12], (height) => string(note(height))),
    spaces: each([-21, -14], (height) => string(note(height))),
  },
  "voice.bells": {
    seconds: 0.8,
    loose: 0.002,
    letters: each([15, 19, 22, 24, 27, 29, 31], (height) => bell(note(height))),
    spaces: each([7, 10], (height) => bell(note(height))),
  },
  "voice.organ": {
    seconds: 0.16,
    loose: 0.002,
    letters: each([-14, -12, -9, -7, -5, -2, 0, 3], (height) => pipes(note(height))),
    spaces: each([-21, -26], (height) => pipes(note(height), 0.15)),
  },
};

/** A felt hammer on something heavy: low and short, and it says no more than that. */
const thud: Draw = (out) => {
  hold(out, { hertz: 250, to: 165, length: 0.13, rise: 0.004, fall: 0.11 });
  hold(out, { hertz: 500, to: 330, length: 0.08, rise: 0.004, fall: 0.07, gain: 0.35 });
};

export const mistake = (): Samples => made(0.14, 2 * STRIKE, thud);

/** Seconds from one star to the next: as long as a jump of the ball between them. */
export const STEP = 0.36;

/** A note of the phrases: marimba and bell together, longer than any key. */
const sing =
  (height: number, at: number, gain = 1): Draw =>
  (out) => {
    const hertz = note(height);
    ring(out, { at, hertz, fade: 0.9, rise: 0.002, gain });
    ring(out, { at, hertz: hertz * 2, fade: 0.5, gain: gain * 0.25 });
    ring(out, { at, hertz: hertz * 3.98, fade: 0.12, gain: gain * 0.2 });
  };

const together =
  (...parts: readonly Draw[]): Draw =>
  (out) =>
    parts.forEach((part) => part(out));

/** One note for each star, always higher. The third brings the whole chord. */
const CLIMB = [
  sing(3, 0),
  sing(7, STEP),
  sing(10, 2 * STEP),
  together(
    sing(3, 3 * STEP, 0.6),
    sing(7, 3 * STEP, 0.6),
    sing(10, 3 * STEP, 0.6),
    sing(15, 3 * STEP),
  ),
];

export type Phrase = "one" | "two" | "three" | "level" | "rank";

/** Each phrase: how long it takes, how many notes loud, and what it plays. */
const PHRASES: Readonly<Record<Phrase, readonly [seconds: number, loud: number, Draw]>> = {
  one: [0.9, 4, together(...CLIMB.slice(0, 1))],
  two: [STEP + 0.9, 8, together(...CLIMB.slice(0, 2))],
  three: [3 * STEP + 1.1, 18, together(...CLIMB)],
  // Four quick steps up, in small bells.
  level: [
    1.2,
    8,
    together(
      ...[10, 15, 19, 22].map((height, index): Draw => (out) => {
        bell(note(height), 1)(out.subarray(Math.round(index * 0.09 * RATE)));
      }),
    ),
  ],
  // Two chords below and one that opens: it happens a few times a year.
  rank: [
    2.4,
    30,
    together(
      ...[-4, 0, 3, 8].map((height) => sing(height, 0, 0.7)),
      ...[-2, 2, 5, 10].map((height) => sing(height, STEP, 0.7)),
      ...[-9, 3, 7, 10, 15].map((height) => sing(height, 2 * STEP, 0.8)),
      ...[19, 22, 27].map((height, index) => sing(height, 2 * STEP + 0.09 * (index + 1), 0.4)),
    ),
  ],
};

export function phrase(name: Phrase): Samples {
  const [seconds, loud, draw] = PHRASES[name];
  return made(seconds, loud * STRIKE, draw);
}

/**
 * Which letter of a voice comes next: a step or two up or down, turning now and then, never the
 * same twice. On a marimba it is a tune, on wood nobody notices.
 */
export function walk(chance: () => number = Math.random): (count: number) => number {
  let place = 0;
  let way = 1;
  return (count) => {
    if (chance() < 0.25) way = -way;
    if (place + way < 0 || place + way >= count) way = -way;
    place = Math.max(0, Math.min(count - 1, place + way * (chance() < 0.3 ? 2 : 1)));
    return place;
  };
}
