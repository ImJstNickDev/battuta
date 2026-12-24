/** The path: every unit opens some letters, in six stops. The last one opens the next unit. */
import { linesOf, sentencesWith, wordsWith } from "./words";

export type Kind = "letters" | "words" | "sentences" | "sprint" | "rain" | "challenge" | "exam";

export interface Stop {
  readonly kind: Kind;
  readonly name: string;
  /** Written on its key. The rain has a drawing instead. */
  readonly sign: string;
  readonly time: string;
  /** Letters that have just arrived: the hands show them without waiting. */
  readonly fresh: string;
  readonly lines: readonly string[];
}

export interface Unit {
  readonly title: string;
  /** What it gives, in one sentence. */
  readonly gain: string;
  readonly stops: readonly Stop[];
  /** Every letter known in this unit, the new ones too. */
  readonly letters: ReadonlySet<string>;
}

/** New letters of each unit, and how many Italian words out of 100 can be written after it. */
const STEPS: readonly [letters: string, share: number][] = [
  ["isamet", 19],
  ["or", 27],
  ["cp", 37],
  ["nv", 49],
  ["dl", 60],
  ["gu", 75],
  ["hb", 87],
  ["fz", 92],
  ["qàè", 97],
  ["éìòù", 99],
  ["jkwxy", 100],
];

const NAMES: Record<Kind, readonly [name: string, time: string]> = {
  letters: ["Lettere nuove", "3 minuti"],
  words: ["Parole", "3 minuti"],
  sentences: ["Frasi", "4 minuti"],
  sprint: ["Sprint", "30 secondi"],
  rain: ["Pioggia", "un minuto"],
  challenge: ["Sfida", "2 minuti"],
  exam: ["Prova", "2 minuti"],
};

const list = (letters: string) => {
  const all = Array.from(letters, (letter) => letter.toUpperCase());
  return [all.slice(0, -1).join(", "), all.at(-1)].filter(Boolean).join(" e ");
};

type Texts = Partial<Record<Kind, readonly string[]>>;

/** Texts written by hand, for the units that are played most. */
const TEXTS: Record<number, Texts> = {
  0: {
    words: ["sette siamesi e sei matasse", "mia mamma ti ama assai"],
    challenge: ["siete stati assieme sei mesi", "sistemate i temi e i testi"],
  },
  5: {
    letters: [
      "gusto guida lungo giugno luglio agosto legge luogo",
      "gatto giusto gruppo lingua sangue uguale auguri pugno",
    ],
    sentences: [
      "oggi il gatto grigio legge il giornale sul tappeto di nonna",
      "poi guarda la pioggia e gira la pagina con un colpo di coda",
      "a giugno la luna sorge tardi e gli alti pini sognano la neve",
    ],
    challenge: [
      "ogni viaggio lungo comincia dal sentiero dietro la collina",
      "la nonna taglia il pane e mangia un grappolo di uva matura",
      "gli amici del paese vanno al mare e tornano a luglio passato",
    ],
  },
};

/** The first six letters come two at a time, before anything else. */
const PAIRS: readonly [letters: string, lines: readonly string[]][] = [
  ["is", ["si si sii si sii sii si", "sii si si sii si si sii"]],
  ["am", ["mia mai sia sai ama mais massa", "mia mamma ama assai"]],
  ["et", ["sette mesi e sei temi", "tesse e mette assieme sei matasse"]],
];

function unit(index: number): Unit {
  const [fresh = "", share = 0] = STEPS[index] ?? [];
  const letters = new Set(STEPS.slice(0, index + 1).flatMap(([some]) => Array.from(some)));
  const words = (seed: number) => wordsWith(letters, fresh, 10 * index + seed);
  const sentences = sentencesWith(letters, fresh);
  const stop = (kind: Kind, sign: string, lines: readonly string[]): Stop => {
    const [name, time] = NAMES[kind];
    const guided = kind === "challenge" || kind === "sprint" ? "" : fresh;
    const written = TEXTS[index]?.[kind] ?? lines;
    // There may be no sentences yet for so few letters.
    return {
      kind,
      name,
      sign,
      time,
      fresh: guided,
      lines: written.length ? written : linesOf(words(3), 3),
    };
  };
  const next = STEPS[index + 1]?.[0] ?? "";
  // The word on its key is short, and has a letter that has just arrived.
  const sample = words(5).find((word) => word.length === 4) ?? "";
  const reading = [
    stop("words", sample, linesOf(words(2), 3)),
    stop("sentences", "", sentences.slice(0, 3)),
    stop("sprint", "30 s", linesOf(words(4), 12)),
    stop(
      "rain",
      "",
      words(1)
        .filter((word) => word.length > 2 && word.length < 7)
        .slice(0, 40),
    ),
  ];
  const opening =
    index > 0
      ? [stop("letters", Array.from(fresh).join(" "), linesOf(words(0), 2))]
      : PAIRS.map(([pair, lines]) => ({
          kind: "letters" as const,
          name: list(pair),
          sign: Array.from(pair).join(" "),
          time: "2 minuti",
          // The space bar is new too.
          fresh: `${pair} `,
          lines,
        }));
  return {
    title: index > 0 ? list(fresh) : "Le prime sei lettere",
    gain: `Con ${index > 0 ? list(fresh) : "queste"} scrivi ${share} parole italiane su 100.`,
    letters,
    stops: [
      ...opening,
      // Every unit has six stops.
      ...(index > 0 ? reading : reading.filter(({ kind }) => kind === "words" || kind === "rain")),
      stop("challenge", Array.from(next).slice(0, 3).join(" "), sentences.slice(3, 6)),
    ],
  };
}

/** After the letters the path goes on with the slowest pairs of whoever is typing. */
function pairUnit(): Unit {
  const { letters, stops } = unit(STEPS.length - 1);
  const signs = ["g l", "egli", "", "30 s", "", "g n"];
  const words =
    "egli foglio luglio meglio voglio maglia taglio figlia sveglia scoglio famiglia bottiglia consiglio coniglio ritaglio raccoglie".split(
      " ",
    );
  const lines: Texts = {
    letters: [
      "figlio foglia maglia luglio famiglia bottiglia",
      "moglie taglia sveglia consiglio coniglio aglio",
    ],
    words: linesOf(words, 3),
    sprint: linesOf([...words, ...words.toReversed(), ...words], 12),
    rain: words.filter((word) => word.length < 8),
    sentences: [
      "Meglio uno sbaglio oggi che un consiglio domani.",
      "La zia taglia la torta a metà e sceglie la metà migliore.",
      "Voglio quegli occhiali: con questi vedo solo bottiglie.",
    ],
    challenge: [
      "Chi si sveglia alle 7 raccoglie l'aglio, gli altri l'odore.",
      "Perché togliere gli scogli? Così il mare non ha più appigli.",
      "Però il coniglio è saggio: se il figlio russa, lui veglia.",
    ],
  };
  return {
    title: "GL",
    gain: "È la coppia di lettere che ti prende più tempo.",
    letters: new Set([...letters, ".", ",", ":", "?", "'", "7"]),
    stops: stops.map(({ kind, name, time, lines: others }, index) => ({
      kind,
      name: kind === "letters" ? "La coppia" : name,
      sign: signs[index] ?? "",
      time,
      fresh: "",
      lines: lines[kind] ?? others,
    })),
  };
}

/** The test for a rank, with everything met so far. */
export function examOf({ letters }: Unit): Stop {
  const [name, time] = NAMES.exam;
  const lines = sentencesWith(letters, "").slice(0, 4);
  return { kind: "exam", name, sign: "", time, fresh: "", lines };
}

export const UNITS: readonly Unit[] = [...STEPS.map((_, index) => unit(index)), pairUnit()];
