/** Two scales: the level says how much somebody practised, the rank how fast they are. */

const LEVELS: readonly [from: number, name: string][] = [
  [0, "Novizio"],
  [11, "Apprendista"],
  [21, "Copista"],
  [36, "Scrivano"],
  [51, "Dattilografo"],
  [66, "Stenografo"],
  [81, "Virtuoso"],
  [100, "Maestro"],
];

export interface Level {
  readonly number: number;
  readonly name: string;
  /** Points still missing for the next one. */
  readonly missing: number;
  /** How much of the way to the next one is done, from 0 to 1. */
  readonly share: number;
  /** The name that comes with the next one, when it changes. */
  readonly opens?: string;
}

const nameOf = (level: number) => LEVELS.findLast(([first]) => first <= level)?.[1] ?? "";

/** The points that a level takes, from the first day. */
const pointsFor = (level: number) => 100 * level * level;

export function levelOf(points: number): Level {
  const number = Math.min(100, Math.floor(Math.sqrt(points / 100)));
  const [from, to] = [pointsFor(number), pointsFor(number + 1)];
  const [name, next] = [nameOf(number), nameOf(number + 1)];
  return {
    number,
    name,
    missing: to - points,
    share: (points - from) / (to - from),
    ...(next !== name && { opens: next }),
  };
}

export interface Rank {
  readonly name: string;
  /** Words a minute for its three divisions, from the lowest. The last rank has only one. */
  readonly speeds: readonly number[];
  /** Beats a minute of its metronome. */
  readonly tempo: number;
}

export const RANKS: readonly Rank[] = [
  { name: "Largo", speeds: [0, 5, 10], tempo: 50 },
  { name: "Adagio", speeds: [15, 19, 23], tempo: 70 },
  { name: "Andante", speeds: [27, 31, 35], tempo: 90 },
  { name: "Moderato", speeds: [39, 43, 47], tempo: 110 },
  { name: "Allegro", speeds: [51, 56, 61], tempo: 132 },
  { name: "Vivace", speeds: [66, 72, 78], tempo: 160 },
  { name: "Presto", speeds: [84, 91, 98], tempo: 184 },
  { name: "Prestissimo", speeds: [105], tempo: 208 },
];

/** Where somebody stands: the rank, and its division from 0 (called 3) to 2 (called 1). */
export interface Standing {
  readonly rank: number;
  readonly division: number;
}

/** Every division of every rank, from the lowest. */
export const STANDINGS: readonly Standing[] = RANKS.flatMap(({ speeds }, rank) =>
  speeds.map((_, division) => ({ rank, division })),
);

/** Its place among them, from 0. */
export const placeOf = ({ rank, division }: Standing) =>
  STANDINGS.findIndex((one) => one.rank === rank && one.division === division);

/** Words a minute that a rank asks for. */
export const speedOf = ({ rank, division }: Standing) => RANKS[rank]?.speeds[division] ?? 0;

/** "Largo 3", "Largo 2", "Largo 1", then "Adagio 3": the last rank has no divisions. */
export function standingName({ rank, division }: Standing): string {
  const { name, speeds } = RANKS[rank] ?? { name: "", speeds: [] };
  return speeds.length > 1 ? `${name}\u00a0${speeds.length - division}` : name;
}

export const nextStanding = (standing: Standing): Standing | undefined =>
  STANDINGS[placeOf(standing) + 1];
