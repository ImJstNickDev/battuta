/** Names that come with the content: of a unit, a book, a keyboard, a language. */
import { LANGUAGES } from "../learn/content";
import type { Names } from "../learn/types";
import { getLocale } from "../paraglide/runtime";

/** The apostrophe of print. In a text to type it stays as it is on the key. */
export const curved = (text: string): string => text.replaceAll("'", "’");

/** In the language of the interface. The texts to type have straight apostrophes, names do not. */
export const named = (names: Names): string => curved(names[getLocale()] ?? names["en"] ?? "");

/** As its `language.json` says, or else as the browser does. */
const languageIn = (code: string, by: string): string =>
  LANGUAGES.find((one) => one.code === code)?.names[by] ??
  new Intl.DisplayNames(by, { type: "language" }).of(code) ??
  code;

/** As the people who speak it write it, at the beginning of a line: "Italiano". */
export function ownName(code: string): string {
  const name = languageIn(code, code);
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
}

/** In the language of the page, inside a sentence: "inglese". */
export const ourName = (code: string): string => languageIn(code, getLocale());
