/** The Italian ISO keyboard: where every key is and which finger presses it. */

/** From the left little finger (0) to the right little finger (7). Thumbs are not drawn. */
export type Finger = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Key {
  readonly character: string;
  /** Centre of the key, in key widths from the left edge of the keyboard. */
  readonly x: number;
  /** 0 is the row of digits, 3 the lowest row of letters. */
  readonly row: number;
  /** Slanted column, counted from the one of `1 q a z`. */
  readonly lane: number;
  readonly finger: Finger;
}

/** Characters of a row, lane of the first one, centre of the first one. */
const ROWS: [characters: string, lane: number, x: number][] = [
  ["\\1234567890'ì", -1, 0.5],
  ["qwertyuiopè+", 0, 2],
  ["asdfghjklòàù", 0, 2.25],
  ["<zxcvbnm,.-", -1, 1.75],
];

const FINGER_OF_LANE: Finger[] = [0, 1, 2, 3, 3, 4, 4, 5, 6, 7];

export const KEYS: readonly Key[] = ROWS.flatMap(([characters, lane, x], row) =>
  Array.from(characters, (character, index) => ({
    character,
    x: x + index,
    row,
    lane: lane + index,
    finger: lane + index < 0 ? 0 : (FINGER_OF_LANE[lane + index] ?? 7),
  })),
);

const BY_CHARACTER = new Map(KEYS.map((key) => [key.character, key]));

/** The lane in which each finger rests, and the key it rests on. */
export const REST_LANE: readonly number[] = [0, 1, 2, 3, 6, 7, 8, 9];
/** Where the eight fingers rest, from the left little finger. */
export const REST_KEY: readonly string[] = Array.from("asdfjklò");

export const FINGER_NAMES = [
  "mignolo sinistro",
  "anulare sinistro",
  "medio sinistro",
  "indice sinistro",
  "indice destro",
  "medio destro",
  "anulare destro",
  "mignolo destro",
] as const;

/** The finger that types a character, without its hand. */
export const fingerOf = (character: string) =>
  FINGER_NAMES[findKey(character)?.key.finger ?? 0].split(" ")[0] ?? "";

/** Characters that need Shift, by the character on the same key. */
const SHIFTED = new Map([
  ["?", "'"],
  ["!", "1"],
  [":", "."],
  [";", ","],
  ['"', "2"],
  ["é", "è"],
]);

/** The key that types a character, and whether it needs Shift. */
export function findKey(character: string): { key: Key; shift: boolean } | undefined {
  const plain = BY_CHARACTER.get(character);
  if (plain) return { key: plain, shift: false };
  const key = BY_CHARACTER.get(SHIFTED.get(character) ?? character.toLowerCase());
  return key && { key, shift: true };
}

/** How a finger reaches a key: "indice sinistro, un tasto a destra della f". */
export function directions(character: string): string {
  if (character === " ") return "pollice, barra spaziatrice";
  const found = findKey(character);
  if (!found) return "";
  const { key, shift } = found;
  const rest = REST_KEY[key.finger];
  const side = key.lane - (REST_LANE[key.finger] ?? 0);
  const across =
    side !== 0 &&
    `${Math.abs(side) === 1 ? "un tasto" : "due tasti"} a ${side > 0 ? "destra" : "sinistra"}`;
  const steps = [
    ["due file sopra", "una fila sopra", "", "una fila sotto"][key.row],
    across && (key.row === 2 ? `${across} della ${rest}` : across),
  ].filter(Boolean);
  if (key.row !== 2) steps[0] += ` la ${rest}`;
  const way = [FINGER_NAMES[key.finger], ...(steps.length > 0 ? steps : ["dove riposa"])];
  if (!shift) return way.join(", ");
  return `Maiusc con il mignolo ${key.finger < 4 ? "destro" : "sinistro"} e ${way.join(", ")}`;
}
