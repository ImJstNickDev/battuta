/** The keyboard of somebody, key by key, with what is known about each. Pure. */
import { placeOf } from "../../learn/layouts";
import type { Layout } from "../../learn/types";
import { written } from "../../look/hands";
import type { KeyTime } from "../../metrics/keys";

export interface BoardKey {
  /** `KeyboardEvent.code`. */
  readonly code: string;
  /** What it types by itself. Nothing for the space bar, which has a name in every language. */
  readonly name: string;
  readonly row: number;
  readonly lane: number;
  /** Missing when it was never met. */
  readonly known?: KeyTime;
}

/** Row by row, from the left. */
export function boardOf(layout: Layout, met: readonly KeyTime[]): readonly BoardKey[] {
  return [...Object.entries(layout.keys), ["Space", [""]] as const]
    .flatMap(([code, [value]]) => {
      const place = placeOf(code, layout.shape);
      if (!place) return [];
      const { row, lane } = place;
      const known = met.find((one) => one.row === row && one.lane === lane);
      return [{ code, name: written(value), row, lane, ...(known && { known }) }];
    })
    .toSorted((one, two) => one.row - two.row || one.lane - two.lane);
}

const lostOn = ({ known }: BoardKey) => known?.time?.lost ?? -1e9;

/** The keys that take the most time away first. */
export const byTimeLost = (keys: readonly BoardKey[]): readonly BoardKey[] =>
  keys.toSorted((one, two) => lostOn(two) - lostOn(one));

/** Only the ones that surely are slow. */
export const slowestKeys = (keys: readonly BoardKey[]): readonly BoardKey[] =>
  byTimeLost(keys).filter(({ known }) => known?.time?.slow);
