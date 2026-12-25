/** One key at a time: how long it takes, how often it goes wrong, and what is struck instead. */
import params from "../../../shared/params.json" with { type: "json" };
import type { Numbers } from "./run";
import { type Hand, isSlow, slowerBy, type Times } from "./times";
import { type KeyNumbers, slipsByLetter } from "./totals";

const rules = params.metrics;

export interface KeyTime {
  /** Where it is, as in `Reach`. */
  readonly row: number;
  readonly lane: number;
  /** For everything that it types, with Shift and AltGr too. */
  readonly strikes: number;
  readonly slips: number;
  readonly certain: boolean;
  /** Only by itself, without anything held down. Missing when too few presses have said it. */
  readonly time?: {
    /** How many times the usual pace it takes. */
    readonly times: number;
    /** Seconds beyond the usual pace in an hour of typing. Negative when it is quicker. */
    readonly lost: number;
    readonly slow: boolean;
  };
  /** Presses still to come before there is a `time`. */
  readonly needed: number;
  /** The key that is struck in its place most often, by what it types. */
  readonly instead?: { readonly typed: string; readonly times: number };
}

/** Every key that was met. `times` comes from the same numbers. */
export function keysMet(
  numbers: readonly Numbers[],
  hand: Hand,
  { pace, letters }: Pick<Times, "pace" | "letters">,
): KeyTime[] {
  const typing = numbers.reduce((sum, { sort, time }) => sum + (sort === "paced" ? 0 : time), 0);
  const hour = (ms: number) => (ms * 3600) / typing;
  const timeOf = (character: string, { times, timed }: KeyNumbers): KeyTime["time"] => {
    const letter = letters.find((one) => one.letter === character);
    if (letter) return { times: letter.times, lost: hour(letter.ms), slow: isSlow(letter) };
    if (times === undefined || pace === 0) return undefined;
    // A mark, or a digit, is not in a word: it is compared with a letter.
    const sure = slowerBy(rules.pair.slower, Math.log(times), rules.spread / timed);
    return { times, lost: hour(timed * pace * (times - 1)), slow: isSlow({ sure }) };
  };

  const wrong = new Map<string, Map<string, number>>();
  for (const one of numbers)
    for (const [wanted, typed, times] of one.wrong) {
      const place = placeOf(hand, wanted);
      if (!place) continue;
      const others = wrong.get(place.id) ?? new Map<string, number>();
      others.set(typed, (others.get(typed) ?? 0) + times);
      wrong.set(place.id, others);
    }

  const keys = Map.groupBy(
    [...slipsByLetter(numbers)].flatMap(([character, known]) => {
      const place = placeOf(hand, character);
      return place ? [{ character, known, ...place }] : [];
    }),
    ({ id }) => id,
  );
  return [...keys].flatMap(([id, all]) => {
    const [first] = all;
    if (!first) return [];
    const strikes = all.reduce((sum, { known }) => sum + known.strikes, 0);
    const plain = all.find(({ alone }) => alone);
    const time = plain && timeOf(plain.character, plain.known);
    const [instead] = [...(wrong.get(id) ?? [])].toSorted(([, a], [, b]) => b - a);
    return [
      {
        row: first.row,
        lane: first.lane,
        strikes,
        slips: all.reduce((sum, { known }) => sum + known.slips, 0),
        certain: strikes >= rules.letter.strikes,
        needed: time ? 0 : Math.max(1, rules.letter.presses - (plain?.known.timed ?? 0)),
        ...(time && { time }),
        ...(instead &&
          instead[1] >= rules.swaps && { instead: { typed: instead[0], times: instead[1] } }),
      },
    ];
  });
}

/** The key that gives a character. After a dead key it is the second one, as for the fingers. */
function placeOf(hand: Hand, character: string) {
  const reaches = hand(character);
  const last = reaches.at(-1);
  if (!last) return undefined;
  const { row, lane, shift, altGr } = last;
  return { id: `${row} ${lane}`, row, lane, alone: reaches.length === 1 && !shift && !altGr };
}
