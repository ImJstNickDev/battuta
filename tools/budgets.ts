/**
 * Says whether the built app is heavier than `budgets.json` allows.
 *
 * In CI too much weight is a failure, so that nothing heavier than promised is published. On a
 * computer it is only said: parts that are still being made may meet first and slim down later.
 *
 * Sizes are those of the Brotli copies, which is what browsers download.
 * 1 KB is 1,000 bytes.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import budgets from "./budgets.json" with { type: "json" };

interface Chunk {
  file: string;
  isEntry?: boolean;
  imports?: string[];
  css?: string[];
  assets?: string[];
}

const DIST = process.argv[2] ?? "web/dist";
const manifest: Record<string, Chunk> = JSON.parse(
  readFileSync(join(DIST, ".vite/manifest.json"), "utf8"),
);

/**
 * The files a first visit needs: what the page names, the pages that somebody meets before the
 * first key, and everything that those import. Any other part loaded with `import()` waits.
 */
function firstLoad(): Set<string> {
  const page = readFileSync(join(DIST, "index.html"), "utf8");
  const named = Array.from(page.matchAll(/(?:src|href)="\/([^"]+)"/g), ([, file]) => file ?? "");
  const files = new Set<string>(["index.html"]);
  const visit = (name: string) => {
    const chunk = manifest[name];
    if (!chunk) throw new Error(`${name} is not in the built app: correct tools/budgets.json`);
    if (files.has(chunk.file)) return;
    for (const file of [chunk.file, ...(chunk.css ?? []), ...(chunk.assets ?? [])]) files.add(file);
    chunk.imports?.forEach(visit);
  };
  for (const [name, chunk] of Object.entries(manifest)) if (chunk.isEntry) visit(name);
  budgets.firstPages.forEach(visit);
  return new Set([...files, ...named]);
}

function downloadSize(file: string): number {
  const path = join(DIST, file);
  return statSync(existsSync(`${path}.br`) ? `${path}.br` : path).size;
}

const sum = (files: Iterable<string>) =>
  Array.from(files, downloadSize).reduce((total, size) => total + size, 0);

const loaded = firstLoad();
const isFont = (file: string) => extname(file) === ".woff2";
const fonts = [...loaded].filter(isFont);
/** Only who wears a typeface of the shop downloads it. */
const worn = readdirSync(DIST, { recursive: true, encoding: "utf8" }).filter(
  (file) => isFont(file) && !loaded.has(file),
);
/** What the first lesson asks for after its page: the parts are not in the graph of the pages. */
const firstTexts = new Map<string, string[]>();
for (const [name, { file }] of Object.entries(manifest)) {
  const [, language = ""] = /content\/languages\/([^/]+)\/(?:course|early)$/u.exec(name) ?? [];
  if (language) firstTexts.set(language, [...(firstTexts.get(language) ?? []), file]);
}
const rows = [
  { ...budgets.firstKeyScripts, size: sum([...loaded].filter((file) => extname(file) === ".js")) },
  { ...budgets.firstVisit, size: sum(loaded) },
  { ...budgets.firstTexts, size: Math.max(0, ...Array.from(firstTexts.values(), sum)) },
  { ...budgets.fonts, size: sum(fonts) },
  { ...budgets.wornFont, size: Math.max(0, ...worn.map(downloadSize)) },
];

for (const { what, limitKB, size } of rows) {
  const kilobytes = size / 1000;
  const over = kilobytes > limitKB;
  if (over && process.env.CI) process.exitCode = 1;
  console.log(
    `${over ? "OVER" : "ok  "} ${kilobytes.toFixed(1).padStart(6)} of ${limitKB} KB  ${what}`,
  );
}
