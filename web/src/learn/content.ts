/** Loads the pieces of `content/` that a page needs, once. Each is a file with a name of its own. */
import type { Course, Layout, Names } from "./types";

/** Typing languages, in the order in which they are offered. */
export const LANGUAGES: readonly { readonly code: string; readonly name: string }[] = [
  { code: "it", name: "Italiano" },
  { code: "en", name: "English" },
];

/** What is needed to offer a keyboard, without loading it. */
export interface LayoutInfo {
  readonly id: string;
  readonly name: Names;
  readonly system: Layout["system"];
}

export const LAYOUTS: readonly LayoutInfo[] = [];

export function loadCourse(language: string): Promise<Course> {
  throw new Error(`not written yet: ${language}`);
}

export function loadLayout(id: string): Promise<Layout> {
  throw new Error(`not written yet: ${id}`);
}
