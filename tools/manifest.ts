/** What Vite wrote about the built app: which file needs which. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

interface Chunk {
  readonly file: string;
  readonly isEntry?: boolean;
  readonly imports?: readonly string[];
  readonly css?: readonly string[];
  readonly assets?: readonly string[];
}

/** By the source that each comes from. */
export const chunksOf = (dist: string): Readonly<Record<string, Chunk>> =>
  JSON.parse(readFileSync(join(dist, ".vite/manifest.json"), "utf8"));

/** The files that `index.html` names. */
export function namedBy(html: string): string[] {
  return Array.from(html.matchAll(/(?:src|href)="\/([^"]+)"/g), ([, file]) => file ?? "");
}

/** The files that some sources need, and the ones that the page starts with. */
export function filesFor(dist: string, sources: readonly string[]): Set<string> {
  const chunks = chunksOf(dist);
  const files = new Set<string>();
  const seen = new Set<string>();
  const visit = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    const chunk = chunks[name];
    if (!chunk) throw new Error(`${name} is not in the built app: correct tools/budgets.json`);
    for (const file of [chunk.file, ...(chunk.css ?? []), ...(chunk.assets ?? [])]) files.add(file);
    chunk.imports?.forEach(visit);
  };
  for (const [name, { isEntry }] of Object.entries(chunks)) if (isEntry) visit(name);
  sources.forEach(visit);
  return files;
}
