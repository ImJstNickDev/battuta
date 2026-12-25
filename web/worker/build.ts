/** Writes `sw.js` next to the built app: the worker, with the list of the files of this build. */
import { createHash } from "node:crypto";
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { build } from "vite";
import { chunksOf, filesFor, namedBy } from "../../tools/manifest.ts";
import { compress } from "../../tools/precompress.ts";

const DIST = join(import.meta.dirname, "../dist");

/** What is downloaded: the Brotli copy, if there is one. */
function sizeOf(file: string): number {
  const path = join(DIST, file);
  return statSync(existsSync(`${path}.br`) ? `${path}.br` : path).size;
}

const ICON = "favicon.svg";
const html = readFileSync(join(DIST, "index.html"), "utf8");
const named = namedBy(html).filter((file) => file.startsWith("assets/"));
// Without a network all of the app works, but the pages of the administrators: they need the server.
// Every language begins, on every keyboard.
const EVERYBODY =
  /^(src\/(?!pages\/admin)|virtual:content\/(layouts\/|languages\/[^/]+\/(course|early)$))/u;
// The stops ask for these, and a version can have some that the one before did not have.
const TEXTS = /^virtual:content\/languages\/[^/]+\/(?!branches|sources|sentences\/exam)/u;
const filesOf = (sources: RegExp) =>
  filesFor(
    DIST,
    Object.keys(chunksOf(DIST)).filter((name) => sources.test(name)),
  );
const found = (pattern: string) =>
  globSync(pattern, { cwd: DIST, exclude: ["**/*.{br,gz}"] }).toSorted();
/** The names of these stay the same when they change. */
const plain = [ICON, ...found("looks/*")];
const needed = new Set([...plain, ...named, ...filesOf(EVERYBODY)]);
const texts = filesOf(TEXTS);
const files = [...plain, ...found("assets/*")];
const list = Object.fromEntries(
  files.map((file) => [`/${file}`, [sizeOf(file), needed.has(file) ? 2 : texts.has(file) ? 1 : 0]]),
);

const version = createHash("sha256");
for (const file of ["index.html", ...plain]) version.update(readFileSync(join(DIST, file)));
version.update(files.join());

await build({
  configFile: false,
  logLevel: "warn",
  define: {
    LIST: JSON.stringify(list),
    NAMED: JSON.stringify(named),
    VERSION: JSON.stringify(version.digest("hex").slice(0, 12)),
  },
  build: {
    outDir: DIST,
    emptyOutDir: false,
    copyPublicDir: false,
    target: ["chrome123", "firefox128", "safari18"],
    rolldownOptions: {
      input: join(import.meta.dirname, "worker.ts"),
      output: { format: "iife", entryFileNames: "sw.js" },
    },
  },
});

await compress(join(DIST, "sw.js"));
