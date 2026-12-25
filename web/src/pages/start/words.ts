/** Names of languages and of keyboards, in the language of the interface. */
import { named, ourName } from "../../app/names";
import type { Names } from "../../learn/types";
import { getLocale } from "../../paraglide/runtime";

const list = new Intl.ListFormat(getLocale(), { type: "conjunction" });

export const inWords = (things: readonly string[]): string => list.format(things);

const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

export const languageTitle = (code: string): string => capital(ourName(code));

/** Without the system, which is the one of this computer: `Italiana (Linux)` is `Italiana`. */
export const titleOf = ({ name }: { readonly name: Names }): string =>
  named(name).replace(/ \([^)]*\)$/u, "");
