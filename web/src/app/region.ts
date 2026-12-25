import { getLocale } from "../paraglide/runtime";

/**
 * The language of the pages with the country of who reads them, for days and hours: `3 January` in
 * London, `January 3` in New York. Numbers are written the same way as inside the messages.
 */
export const region: string =
  navigator.languages.find((one) => one.split("-")[0] === getLocale()) ?? getLocale();
