import { getLocale } from "../paraglide/runtime";

const format = new Intl.NumberFormat(getLocale());

/** A whole number as people write it: 12.480 in Italian, 12,480 in English. */
export const inFigures = (value: number): string => format.format(value);
