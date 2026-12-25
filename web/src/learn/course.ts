/** Reads a course file: recipes become stops, and every unit learns what comes before it. */
import type { Course, StopKind, UnitKind, Names } from "./types";

/** `content/languages/<code>/course.json`. */
export interface CourseFile {
  readonly language: string;
  readonly version: number;
  /** The stops of each kind of unit: what to do, and for how many minutes. */
  readonly recipes: Readonly<Record<UnitKind, readonly (readonly [StopKind, number])[]>>;
  readonly sections: readonly GroupFile[];
  readonly branches: readonly BranchFile[];
}

export interface BranchFile extends GroupFile {
  readonly reason: Names;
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
  readonly reason?: Names;
  readonly keys?: readonly string[];
  /** The groups of letters to train, for a unit about a movement. */
  readonly drill?: readonly string[];
  /** Which texts it wants: `content/README.md` has the list. */
  readonly source?: string;
  /** Other stops than the ones of its kind. */
  readonly stops?: readonly (readonly [StopKind, number])[];
}

export function readCourse(file: CourseFile): Course {
  throw new Error(`not written yet: ${file.language}`);
}
