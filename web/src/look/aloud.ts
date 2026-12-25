/** The same words a second time would not be heard: a screen reader says only what changes. */
export const afresh = (text: string, before: string): string =>
  text === before ? `${text}\u00A0` : text;
