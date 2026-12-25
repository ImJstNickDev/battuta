import type { Names } from "../../learn/types";
import { getLocale } from "../../paraglide/runtime";

/** A name in the language of the interface. */
export const inOurs = (names: Names): string => names[getLocale()] ?? names["en"] ?? "";

/** What a language calls itself: whoever speaks it finds it at once. */
export function nameOf(language: string): string {
  const name = new Intl.DisplayNames(language, { type: "language" }).of(language) ?? language;
  return name.charAt(0).toUpperCase() + name.slice(1);
}
