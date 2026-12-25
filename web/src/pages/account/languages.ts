import { getLocale } from "../../paraglide/runtime";

const nameIn = (code: string, by: string): string =>
  new Intl.DisplayNames(by, { type: "language" }).of(code) ?? code;

/** As the people who speak it write it, at the beginning of a line: "Italiano". */
export function ownName(code: string): string {
  const name = nameIn(code, code);
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
}

/** In the language of the page, inside a sentence: "inglese". Safari would write "Inglese". */
export function ourName(code: string): string {
  const name = nameIn(code, getLocale());
  return getLocale() === "it" ? name.toLowerCase() : name;
}
