/** The typefaces of the shop. Only who wears one, or tries it on, downloads this and its file. */

const FILES = import.meta.glob<string>("./fonts/shop/*.woff2", {
  eager: true,
  import: "default",
  query: "?url",
});

/** Those that are strong enough for a title. The others are made for small letters. */
const FOR_TITLES = new Set([
  "typeface.round",
  "typeface.newspaper",
  "typeface.poster",
  "typeface.pixel",
  "typeface.calligraphy",
]);

const brought = new Map<string, Promise<FontFace>>();

/**
 * Resolves when a text can be shown and measured in this typeface, whose family is its id. Answers
 * with the families for the large titles, or nothing if they keep the usual one. Never rejects: a
 * lesson does not wait for a file that cannot come.
 */
export async function bring(id: string): Promise<string> {
  const url = FILES[`./fonts/shop/${id.replace("typeface.", "")}.woff2`];
  if (!url) return "";
  // Each file has one weight. Asked for a bolder one, the browser must not thicken it by itself.
  const loading =
    brought.get(id) ?? new FontFace(id, `url("${url}")`, { weight: "100 900" }).load();
  brought.set(id, loading);
  try {
    document.fonts.add(await loading);
  } catch {
    brought.delete(id);
    return "";
  }
  return FOR_TITLES.has(id) ? `"${id}", "Atkinson Next", sans-serif` : "";
}
