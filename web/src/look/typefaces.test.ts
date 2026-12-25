import { existsSync, readdirSync, readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import { ITEMS } from "../game/shop";

const FONTS = new URL("fonts/", import.meta.url);
const LANGUAGES = new URL("../../../content/languages/", import.meta.url);
const MESSAGES = new URL("../../messages/", import.meta.url);

/** The place of `cmap` in the list of known tables, in the format WOFF2. */
const CMAP = 0;
/** Tables of this kind are stored in another form, unless they say otherwise. */
const OUTLINES = new Set([10, 11]);

/** The characters that a file can draw, from its table `cmap`. */
function charactersOf(file: Buffer): Set<string> {
  let at = 48;
  const variable = () => {
    for (let value = 0; ;) {
      const byte = file.readUInt8(at++);
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
  };
  let [start, before] = [-1, 0];
  for (let left = file.readUInt16BE(12); left > 0; left--) {
    const flags = file.readUInt8(at++);
    const kind = flags & 63;
    if (kind === 63) at += 4;
    let length = variable();
    const changed = OUTLINES.has(kind) ? flags >> 6 !== 3 : flags >> 6 !== 0;
    if (changed) length = variable();
    if (kind === CMAP) start = before;
    before += length;
  }
  const table = brotliDecompressSync(file.subarray(at)).subarray(start);

  const found = new Set<string>();
  for (let index = table.readUInt16BE(2) - 1; index >= 0; index--) {
    const part = table.subarray(table.readUInt32BE(4 + 8 * index + 4));
    if (part.readUInt16BE(0) !== 4) continue;
    const segments = part.readUInt16BE(6);
    for (let one = 0; one < segments; one += 2) {
      const last = part.readUInt16BE(14 + one);
      const first = part.readUInt16BE(16 + segments + one);
      for (let code = first; code <= last && code < 0xffff; code++)
        found.add(String.fromCharCode(code));
    }
  }
  return found;
}

/** What Spanish, Portuguese and German have besides letters: whoever brings one finds them here. */
const AWAITED = Array.from("¡¿ªº„‚");

const letters = readdirSync(LANGUAGES).flatMap((code) => {
  const { letters: own, marks }: { letters: string; marks: string } = JSON.parse(
    readFileSync(new URL(`${code}/language.json`, LANGUAGES), "utf8"),
  );
  return Array.from(`${own}${own.toUpperCase()}${marks}0123456789 @#€{}[]<>/\\|~`);
});
const words = readdirSync(MESSAGES, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".json"))
  .flatMap((path) => Array.from(readFileSync(new URL(path, MESSAGES), "utf8")))
  .filter((character) => character >= " ");

const sold = ITEMS.filter(({ slot }) => slot === "typeface").map(({ id }) => id.split(".")[1]);
const read = (name: string) => readFileSync(new URL(`${name}.woff2`, FONTS));

test("the first typeface has every character of every language and of the interface", () => {
  const drawn = new Set(
    ["atkinson-next", "more/atkinson-next-more"].flatMap((name) =>
      Array.from(charactersOf(read(name))),
    ),
  );
  expect([...new Set([...letters, ...words, ...AWAITED])].filter((one) => !drawn.has(one))).toEqual(
    [],
  );
});

describe.each(sold)("%s", (name) => {
  // Not every source goes further. What it lacks is drawn with the first typeface.
  test("has every character of Western Europe", () => {
    const drawn = charactersOf(read(`shop/${name}`));
    const near = [...letters, ...AWAITED].filter((one) => one < "\u0100" || "€„‚".includes(one));
    expect(near.filter((character) => !drawn.has(character))).toEqual([]);
  });
});

test.each(["atkinson-next", ...sold.map((name) => `shop/${name}`)])(
  "%s comes with its licence",
  (name) => expect(existsSync(new URL(`${name}-OFL.txt`, FONTS))).toBe(true),
);
