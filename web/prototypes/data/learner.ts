/**
 * Simulated learners: nobody typed these numbers.
 *
 * Each letter gets its own difficulty and a little luck, then the letter of the
 * day comes out of the same rule the app will use: how often a letter occurs,
 * times the time it takes beyond the learner's own average.
 */

/** The 21 Italian letters, with the accented keys after their base. */
export const ALPHABET = Array.from("aàbcdeèfghiìlmnoòpqrstuùvz");

export interface Letter {
  readonly character: string;
  /** Typical time since the previous key, in milliseconds. */
  readonly time: number;
  /** Share of right first strikes we can count on: the low end of the estimate. */
  readonly sure: number;
  /** What the learner often types instead. */
  readonly instead?: string;
}

export interface Learner {
  /** Keystrokes per minute on unseen text, mistakes included. */
  readonly speed: number;
  /** Average time of the letters already met, in milliseconds. */
  readonly pace: number;
  /** Only the letters met so far. */
  readonly letters: ReadonlyMap<string, Letter>;
  /** The letters of today, or the pair when every letter is in. */
  readonly today: readonly string[];
  readonly headline: string;
  readonly detail: string;
  /** Minutes of today's session, and what they are for. */
  readonly plan: readonly (readonly [minutes: number, what: string])[];
  readonly week: string;
  readonly level: string;
}

/**
 * For each letter: its share of running Italian text, in percent; the time it
 * takes a practised typist, compared with the average; what is often typed instead.
 */
const LETTERS: Record<string, readonly [share: number, difficulty: number, instead: string]> = {
  a: [11.7, 0.92, "s"],
  à: [0.3, 1.24, "ò"],
  b: [0.9, 1.2, "v"],
  c: [4.5, 1.02, "v"],
  d: [3.7, 0.95, "s"],
  e: [11.8, 0.86, "r"],
  è: [0.3, 1.16, "p"],
  f: [0.95, 1.02, "d"],
  g: [1.6, 1.04, "h"],
  h: [1.5, 1.1, "g"],
  i: [10.1, 0.88, "u"],
  ì: [0.05, 1.4, "+"],
  l: [6.5, 0.94, "k"],
  m: [2.5, 1.03, "n"],
  n: [6.9, 0.9, "m"],
  o: [9.8, 0.87, "i"],
  ò: [0.1, 1.12, "l"],
  p: [3.05, 1.08, "o"],
  q: [0.5, 1.26, "w"],
  r: [6.4, 0.94, "e"],
  s: [5, 0.95, "a"],
  t: [5.6, 0.92, "r"],
  u: [3, 0.97, "y"],
  ù: [0.1, 1.36, "à"],
  v: [2.1, 1.08, "b"],
  z: [0.5, 1.28, "x"],
};

/** Seconds a letter costs on a page of 1,800 keystrokes, compared with the average. */
export const cost = ({ character, time }: Letter, pace: number) =>
  ((LETTERS[character]?.[0] ?? 0) / 100) * 1800 * ((time - pace) / 1000);

function letters(
  met: string,
  pace: number,
  luck: Record<string, number>,
  sure: (character: string) => number,
): Map<string, Letter> {
  return new Map(
    Array.from(met, (character) => [
      character,
      {
        character,
        time: pace * (LETTERS[character]?.[1] ?? 1) * (luck[character] ?? 1),
        sure: sure(character),
        instead: LETTERS[character]?.[2] ?? "",
      },
    ]),
  );
}

const first: Learner = {
  speed: 40,
  pace: 900,
  letters: new Map(),
  today: Array.from("isamet"),
  headline: "Oggi sei lettere: i, s, a, m, e, t.",
  detail: "Bastano per una settantina di parole vere.",
  plan: [
    [2, "per trovare i tasti"],
    [6, "sulle sei lettere, a coppie"],
    [4, "con le prime parole"],
  ],
  week: "Primo giorno. Per questa settimana ne bastano quattro.",
  level: "Livello 0, Novizio",
};

const TWENTIETH = "isametorcpnvdlgu";
const twentieth: Learner = {
  speed: 62,
  pace: 760,
  letters: letters(
    TWENTIETH,
    760,
    { a: 1.02, c: 0.92, d: 1.1, e: 0.9, g: 1.46, l: 1.1, m: 0.9, n: 1.06, o: 0.96, p: 1.1 },
    // The latest letters have fewer strikes, so there is less to count on.
    (character) => 0.98 - 0.0085 * TWENTIETH.indexOf(character),
  ),
  today: ["g"],
  headline: "Oggi la g: è la lettera che ti fa perdere più tempo.",
  detail: "Con g e u le parole che sai scrivere sono passate da 60 a 75 su 100.",
  plan: [
    [1, "di riscaldamento"],
    [3, "di parole con la g"],
    [5, "di testo mai visto"],
    [2, "di scatti veloci"],
    [1, "a ritmo comodo"],
  ],
  week: "Questa settimana due giorni su quattro.",
  level: "Livello 10, Novizio",
};

const finished: Learner = {
  speed: 200,
  pace: 250,
  letters: letters(
    ALPHABET.join(""),
    250,
    { g: 1.18, l: 1.09, b: 0.94, q: 0.98, p: 0.96, r: 0.99, z: 0.96, à: 0.96, ì: 0.95, ù: 0.92 },
    (character) =>
      "gl".includes(character) ? 0.93 : 0.985 - 0.02 * (LETTERS[character]?.[1] ?? 1),
  ),
  today: ["g", "l"],
  headline: "Oggi la coppia gl: è quella che ti fa perdere più tempo.",
  detail: "Capita sei volte ogni 1.800 battute, e ogni volta ti ferma due decimi di secondo.",
  plan: [
    [1, "di riscaldamento"],
    [2, "di frasi piene di gl"],
    [6, "di testo mai visto"],
    [2, "di scatti veloci"],
    [1, "a ritmo comodo"],
  ],
  week: "Questa settimana tre giorni su quattro.",
  level: "Livello 41, Scrivano",
};

export const LEARNERS = { first, twentieth, finished } as const;
export type Stage = keyof typeof LEARNERS;
