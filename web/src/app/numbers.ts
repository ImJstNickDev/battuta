import { getLocale } from "../paraglide/runtime";

const format = new Intl.NumberFormat(getLocale());

/** A whole number as people write it: 12.480 in Italian, 12,480 in English. */
export const inFigures = (value: number): string => format.format(value);

/** Whether a text that begins with a number is said with a vowel first: Italian writes `l’82%`. */
export const vowelIn = (text: string): "yes" | "no" =>
  /^(?:8|11(?!\d))/u.test(text) ? "yes" : "no";

/** `12.3%`: in a long book one page is less than a hundredth. Nothing but the start is 0%. */
export const inPercent = (share: number): string =>
  new Intl.NumberFormat(getLocale(), { style: "percent", maximumFractionDigits: 1 }).format(
    Math.max(Math.floor(1000 * share), Math.sign(share)) / 1000,
  );
