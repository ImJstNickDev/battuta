/** Numbers the way a person would say them, in Italian. */
const whole = new Intl.NumberFormat("it-IT", {
  maximumFractionDigits: 0,
  useGrouping: "always",
});
const tenth = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });

export const number = (value: number) => whole.format(value);

/** Seconds with one decimal, for a wait: "2,4". */
export const tenths = (milliseconds: number) => tenth.format(milliseconds / 1000);

/** A time next to that of the others: thousandths of a second say nothing to anybody. */
export function compared(time: number, pace: number): string {
  const ratio = time / pace;
  if (ratio < 0.92) return "meno tempo delle altre";
  if (ratio < 1.08) return "lo stesso tempo delle altre";
  if (ratio < 1.35) return "un po’ più tempo delle altre";
  if (ratio < 1.6) return "una volta e mezza il tempo delle altre";
  if (ratio < 1.85) return "quasi il doppio del tempo delle altre";
  if (ratio < 2.4) return "il doppio del tempo delle altre";
  return "più del doppio del tempo delle altre";
}

/** What there is to say about a letter that was met: its time, if it was measured. */
export const timing = (time: number | undefined, pace: number) =>
  time === undefined ? "ancora poche battute per dirlo" : `ti prende ${compared(time, pace)}`;

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "la g", but «gl» between marks: many pairs are also words. */
export const called = (name: string) => (name.length > 1 ? `la coppia «${name}»` : `la ${name}`);
