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

/** For how long a page waits, in milliseconds. After that a typeface is for one of the next pages. */
const PATIENCE = 1500;
const late = new Set<string>();

/**
 * Resolves when a text can be shown and measured in this typeface, whose family is its id. Answers
 * with the families for the large titles, or nothing if they keep the usual one. Never rejects, and
 * never waits for long: a lesson begins with the usual letters if the file does not come. A page
 * that has begun without it goes on without it, or its lines would move.
 */
export async function bring(id: string): Promise<string> {
  const url = FILES[`./fonts/shop/${id.replace("typeface.", "")}.woff2`];
  if (!url) return "";
  // Each file has one weight. Asked for a bolder one, the browser must not thicken it by itself.
  const loading =
    brought.get(id) ?? new FontFace(id, `url("${url}")`, { weight: "100 900" }).load();
  brought.set(id, loading);
  loading.then(
    () => late.delete(id),
    () => brought.delete(id),
  );
  const tooLong = new Promise<undefined>((resolve) => {
    // What is late already is not waited for again: it is there by now, or it is not.
    setTimeout(resolve, late.has(id) ? 0 : PATIENCE);
  });
  const face = await Promise.race([loading, tooLong]).catch(() => undefined);
  if (!face) {
    if (brought.has(id)) late.add(id);
    return "";
  }
  document.fonts.add(face);
  return FOR_TITLES.has(id) ? `"${id}", "Atkinson Next", sans-serif` : "";
}
