/**
 * Writes a Brotli and a gzip copy next to every text file of the built app.
 *
 * Doing it once, at the highest level, costs nothing at run time: the server
 * only picks the copy the browser accepts.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

const TEXT = new Set([".html", ".js", ".css", ".json", ".svg", ".txt", ".webmanifest"]);
/** Below this size the headers outweigh the savings. */
const MIN_SAVING = 64;

const brotli = promisify(brotliCompress);
const zip = promisify(gzip);

export async function precompress(folder: string): Promise<void> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && TEXT.has(extname(entry.name)))
    .map((entry) => join(entry.parentPath, entry.name));
  await Promise.all(files.map(compress));
}

export async function compress(file: string): Promise<void> {
  const bytes = await readFile(file);
  const [br, gz] = await Promise.all([
    brotli(bytes, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
        [constants.BROTLI_PARAM_LGWIN]: constants.BROTLI_MAX_WINDOW_BITS,
        [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
        [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
      },
    }),
    zip(bytes, { level: constants.Z_BEST_COMPRESSION }),
  ]);
  await Promise.all(
    [
      { extension: ".br", copy: br },
      { extension: ".gz", copy: gz },
    ]
      .filter(({ copy }) => bytes.length - copy.length >= MIN_SAVING)
      .map(({ extension, copy }) => writeFile(file + extension, copy)),
  );
}

if (import.meta.main) await precompress(process.argv[2] ?? "web/dist");
