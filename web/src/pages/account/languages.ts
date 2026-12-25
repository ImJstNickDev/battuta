/** How a language is called: as its `language.json` says, or else as the browser does. */
import { LANGUAGES } from "../../learn/content";
import { getLocale } from "../../paraglide/runtime";

const nameIn = (code: string, by: string): string =>
  LANGUAGES.find((one) => one.code === code)?.names[by] ??
  new Intl.DisplayNames(by, { type: "language" }).of(code) ??
  code;

/** As the people who speak it write it, at the beginning of a line: "Italiano". */
export function ownName(code: string): string {
  const name = nameIn(code, code);
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
}

/** In the language of the page, inside a sentence: "inglese". */
export const ourName = (code: string): string => nameIn(code, getLocale());
