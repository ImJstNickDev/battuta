/** Where the ball was, and what is on the page. */
import type { Branch, Course, Names, Unit } from "../../learn/types";
import type { Run } from "../../model";

/** A point where the ball has stood. */
export interface Spot {
  /** The path of a language, or a branch. */
  readonly way: string;
  /** The number of its unit along that way. */
  readonly unit: number;
  readonly place: string;
}

/**
 * The item from which the ball jumps to the one of `now`: -1 is before the first, and nothing means
 * that it stays. It never goes back, and never comes from another way.
 */
export function cameFrom(
  last: Spot | undefined,
  now: Spot,
  places: readonly (string | undefined)[],
): number | undefined {
  if (!last || last.way !== now.way || last.unit > now.unit) return undefined;
  if (last.unit < now.unit) return -1;
  const from = places.indexOf(last.place);
  return from >= 0 && from < places.indexOf(now.place) ? from : undefined;
}

/** A unit by its id, and the branch where it is. */
export function findUnit(
  { units, branches }: Course,
  id: string,
): { readonly unit: Unit; readonly branch?: Branch } | undefined {
  const unit = units.find((one) => one.id === id);
  if (unit) return { unit };
  for (const branch of branches) {
    const found = branch.units.find((one) => one.id === id);
    if (found) return { unit: found, branch };
  }
  return undefined;
}

/** What the places of a branch begin with: `stop:it.code.rust.`, or `book:it.pinocchio.`. */
const beginOf = ({ id, book }: Branch) =>
  book ? `book:${book.replace("/", ".")}.` : `stop:${id}.`;

/** The branches where something has been typed. */
export const followed = ({ branches }: Course, runs: readonly Run[]): readonly Branch[] =>
  branches.filter((branch) => runs.some(({ place }) => place.startsWith(beginOf(branch))));

export interface Family {
  readonly id: string;
  readonly names: Names;
  /** Nothing when its name says enough, or when it holds several branches. */
  readonly reason?: Names;
  readonly branches: readonly Branch[];
}

/** Branches that belong together become one, where the first of them stands. */
export const familiesOf = ({ branches }: Course): readonly Family[] =>
  [...Map.groupBy(branches, ({ id, family }) => family?.id ?? id).values()].flatMap((group) => {
    const [first] = group;
    if (!first) return [];
    const { id, names, reason, family } = first;
    return [{ ...(family ?? { id, names, ...(reason && { reason }) }), branches: group }];
  });
