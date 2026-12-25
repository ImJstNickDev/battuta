import type { Names } from "../../learn/types";
import { getLocale } from "../../paraglide/runtime";

/** A name in the language of the interface. */
export const inOurs = (names: Names): string => names[getLocale()] ?? names["en"] ?? "";
