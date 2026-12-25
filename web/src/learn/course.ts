/** Reads a course file: recipes become stops, and every unit learns what comes before it. */
import params from "../../../shared/params.json" with { type: "json" };
import type { Branch, Course, Names, Section, Stop, StopKind, Unit, UnitKind } from "./types";

/** What to do at each stop, and for how many minutes. The challenge comes last. */
export type Recipe = readonly (readonly [StopKind, number])[];

/** `content/languages/<code>/course.json`. */
export interface CourseFile {
  readonly language: string;
  readonly version: number;
  /** One for each kind of unit, and others with a name of their own. */
  readonly recipes: Readonly<Record<UnitKind, Recipe>> & Readonly<Record<string, Recipe>>;
  /** The keys that the first rows teach for their place, not for their letter: `{"ò": "Semicolon"}`. */
  readonly places?: Readonly<Record<string, string>>;
  readonly sections: readonly GroupFile[];
  readonly branches: readonly BranchFile[];
}

export interface BranchFile extends Omit<GroupFile, "units"> {
  readonly units?: readonly UnitFile[];
  readonly reason?: Names;
  readonly family?: { readonly id: string; readonly names: Names };
  readonly book?: string;
}

export interface GroupFile {
  readonly id: string;
  readonly names: Names;
  /** The stop at the end of the section that gives a pause to whoever wins it. */
  readonly hard?: boolean;
  readonly units: readonly UnitFile[];
}

export interface UnitFile {
  readonly id: string;
  readonly kind: UnitKind;
  readonly names: Names;
  /** Its names where the keyboard lacks some characters that it is about. */
  readonly without?: Names;
  readonly reason?: Names;
  /** Both, for whoever types with one hand. */
  readonly alone?: Unit["alone"];
  readonly keys?: readonly string[];
  /** The groups of letters to train, for a unit about a movement. */
  readonly drill?: readonly string[];
  /** Which texts it wants: `content/README.md` has the list. */
  readonly source?: string;
  /** Another recipe than the one of its kind. */
  readonly recipe?: string;
  /** Other stops than the ones of a recipe. */
  readonly stops?: Recipe;
}

const { early, late, lateFrom } = params.challenge;

function stopsOf(unit: UnitFile, recipe: Recipe, needed: number): Stop[] {
  return recipe.map(([kind, minutes], index) =>
    // The challenge has no number: whoever passed it has passed it, even if a later version of the
    // course has more stops.
    kind === "challenge"
      ? { id: `${unit.id}.${kind}`, kind, minutes, needed }
      : { id: `${unit.id}.${index + 1}`, kind, minutes },
  );
}

/** Tells every unit its number, and which characters have been met before it and in it. */
function inOrder(units: readonly Unit[], before: ReadonlySet<string>): Unit[] {
  let known = before;
  return units.map((unit, index) => {
    if (unit.keys.some((key) => !known.has(key))) known = new Set([...known, ...unit.keys]);
    return { ...unit, number: index + 1, known };
  });
}

/** Whether the challenges of a section already ask for more. The rows of the keys come before. */
export const firstLate = ({ language }: { readonly language: string }) => `${language}.${lateFrom}`;

/** Puts together a course whose units have changed. */
export function assemble(course: Course): Course {
  const units = inOrder(course.units, new Set());
  const all = units.at(-1)?.known ?? new Set();
  return {
    ...course,
    units,
    sections: course.sections.map((section) => ({
      ...section,
      units: units.filter(({ group }) => group === section.id),
    })),
    branches: course.branches.map((branch) => ({ ...branch, units: inOrder(branch.units, all) })),
  };
}

export function readCourse(file: CourseFile): Course {
  const unitsOf = (
    { id: group, units = [], hard }: GroupFile | BranchFile,
    needed: number,
  ): Unit[] =>
    units.map((unit, index) => {
      const {
        id,
        kind,
        names,
        without,
        reason,
        alone,
        keys = [],
        drill,
        source,
        recipe = kind,
      } = unit;
      const steps = unit.stops ?? file.recipes[recipe];
      if (!steps) throw new Error(`${id}: there is no recipe "${recipe}"`);
      const stops = stopsOf(unit, steps, needed);
      if (hard && index === units.length - 1)
        stops.push({
          id: group,
          kind: "hard",
          minutes: params.hard.minutes,
          needed: params.hard.accuracy,
        });
      return {
        id,
        number: 0,
        kind,
        names,
        ...(without && { without }),
        ...(reason && { reason }),
        ...(alone && { alone }),
        keys,
        known: new Set(),
        stops,
        ...(source && { source }),
        ...(drill && { drill }),
        group,
      };
    });

  let needed = early;
  const sections = file.sections.map((section): Section => {
    if (section.id === firstLate(file)) needed = late;
    return { id: section.id, names: section.names, units: unitsOf(section, needed) };
  });
  const branches = file.branches.map((branch): Branch => {
    const { id, names, reason, family, book } = branch;
    const units = unitsOf(branch, late);
    return {
      id,
      names,
      ...(reason && { reason }),
      ...(family && { family }),
      ...(book && { book }),
      units,
    };
  });
  return assemble({
    language: file.language,
    version: file.version,
    ...(file.places && { places: file.places }),
    sections,
    units: sections.flatMap(({ units }) => units),
    branches,
  });
}
