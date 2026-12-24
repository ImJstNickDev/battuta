/**
 * Simulated learners: nobody typed these numbers.
 *
 * Each letter gets its own difficulty and a little luck, then the letter of the
 * day comes out of the same rule the app will use: how often a letter occurs,
 * times the time it takes beyond the learner's own average.
 */

/** The 21 Italian letters, with the accented ones after their base. */
export const ALPHABET = Array.from("aàbcdeèéfghiìlmnoòpqrstuùvz");

export interface Letter {
  readonly character: string;
  /** Typical time since the previous key, in milliseconds. Missing if never measured. */
  readonly time?: number;
  /** Share of right first strikes to expect. With few strikes behind it, it says little. */
  readonly sure: number;
  /** How often it comes, out of 100 letters: a slow letter costs little when it is rare. */
  readonly share: number;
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
  /** Pairs in training: `time` is that of the second letter after the first. */
  readonly pairs: ReadonlyMap<string, Letter>;
  /** The letters of today, or a pair when every letter is in. */
  readonly today: readonly string[];
  readonly headline: string;
  readonly detail: string;
  /** The part of the session that the prototype lets you type. */
  readonly part: string;
  /** How far the course has gone, and what comes next. */
  readonly road: string;
  /** Days of practice in the week, before today and with it. */
  readonly week: readonly [before: string, after: string];
  /** Level at the end of today. */
  readonly level: string;
  /** What the speed used to be. Without a date it only sets the scale of the drawing. */
  readonly before?: { readonly when?: string; readonly speed: number } | undefined;
  readonly tomorrow: string;
  /** Today's page is typed: the home asks for nothing more. */
  readonly done?: boolean;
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
  é: [0.15, 1.3, "è"],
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
        share: LETTERS[character]?.[0] ?? 0,
        instead: LETTERS[character]?.[2] ?? "",
      },
    ]),
  );
}

const first: Learner = {
  speed: 40,
  pace: 900,
  letters: new Map(),
  pairs: new Map(),
  today: Array.from("isamet"),
  headline: "Le prime sei lettere: a, s, e, t con la sinistra, i e m con la destra.",
  detail: "Bastano per una settantina di parole vere.",
  part: "Parte 3 di 3: le prime parole",
  road: "6 lettere su 27. Dopo arrivano la o e la r.",
  week: [
    "Primo giorno: in una settimana ne bastano quattro.",
    "Questa settimana un giorno su quattro.",
  ],
  level: "Livello 1, Novizio",
  tomorrow: "Domani ritrovi le stesse sei lettere, in parole nuove.",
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
  pairs: new Map(),
  today: ["g"],
  headline: "Oggi la g: è la lettera che ti fa perdere più tempo.",
  detail: "Con g e u puoi scrivere 75 parole italiane su 100: prima erano 60.",
  part: "Parte 3 di 5: testo mai visto",
  road: "16 lettere su 27. Dopo arrivano la h e la b.",
  week: ["Questa settimana due giorni su quattro.", "Questa settimana tre giorni su quattro."],
  level: "Livello 10, Novizio",
  before: { when: "due settimane fa", speed: 48 },
  tomorrow: "Domani ancora la g: quando va come le altre, arrivano la h e la b.",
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
  pairs: new Map([["gl", { character: "gl", time: 430, sure: 0.93, share: 1.8 }]]),
  today: ["gl"],
  headline: "Oggi la coppia «gl»: è quella che ti fa perdere più tempo.",
  detail: "Due lettere di fila: la l dopo la g ti prende quasi il doppio del tempo delle altre.",
  part: "Parte 3 di 5: testo mai visto",
  road: "Le lettere ci sono tutte. Da qui si lavora sulle coppie, due lettere di fila.",
  week: [
    "Questa settimana tre giorni su quattro.",
    "Questa settimana quattro giorni su quattro: obiettivo raggiunto.",
  ],
  level: "Livello 41, Scrivano",
  // Below a tenth of difference the app claims no progress, so it looks further back.
  before: { when: "tre mesi fa", speed: 165 },
  tomorrow: "Domani ritrovi «gl» dentro frasi vere.",
};

export const LEARNERS = { first, twentieth, finished } as const;
export type Stage = keyof typeof LEARNERS;
