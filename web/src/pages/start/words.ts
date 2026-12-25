/** Names of languages and of keyboards, in the language of the interface. */
import type { Names } from "../../learn/types";
import { getLocale } from "../../paraglide/runtime";
import { ourName } from "../account/languages";

const here = getLocale();
const list = new Intl.ListFormat(here, { type: "conjunction" });

export const inWords = (things: readonly string[]): string => list.format(things);

const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

export const languageTitle = (code: string): string => capital(ourName(code));

export const nameIn = (names: Names | undefined): string => names?.[here] ?? names?.["en"] ?? "";

/** Without the system, which is the one of this computer: `Italiana (Linux)` is `Italiana`. */
export const titleOf = ({ name }: { readonly name: Names }): string =>
  nameIn(name).replace(/ \([^)]*\)$/u, "");
