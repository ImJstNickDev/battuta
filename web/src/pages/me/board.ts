/** The keyboard of somebody, key by key, with what is known about each. Pure. */
import params from "../../../../shared/params.json" with { type: "json" };
import { dueOf, type Met } from "../../learn/due";
import { placeOf } from "../../learn/layouts";
import type { Layout, PathState } from "../../learn/types";
import { isFile } from "../../learn/whole";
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

/**
 * What the next exercises begin with. The last texts of the path, and most of those after it, are
 * typed as they are written.
 */
export const announced = (
  { unit, finished }: Pick<PathState, "unit" | "finished">,
  met: ReadonlyMap<string, Met>,
  today: string,
): readonly string[] =>
  finished || isFile(unit) ? [] : dueOf(met, unit.known, today).slice(0, params.due.keys);

/** The last day when a key was pressed, whatever it gave: `!` is on the key of the 1. */
export const lastOn = (
  layout: Layout,
  code: string,
  met: ReadonlyMap<string, Pick<Met, "last">>,
): string | undefined =>
  (layout.keys[code] ?? [" "])
    .flatMap((value) => met.get(written(value).toLowerCase())?.last ?? [])
    .toSorted()
    .at(-1);

const lostOn = ({ known }: BoardKey) => known?.time?.lost ?? -1e9;

/** The keys that take the most time away first. */
export const byTimeLost = (keys: readonly BoardKey[]): readonly BoardKey[] =>
  keys.toSorted((one, two) => lostOn(two) - lostOn(one));

/** Only the ones that surely are slow. */
export const slowestKeys = (keys: readonly BoardKey[]): readonly BoardKey[] =>
  byTimeLost(keys).filter(({ known }) => known?.time?.slow);
