/** Numbers the way a person would say them, in Italian. */
const whole = new Intl.NumberFormat("it-IT", {
  maximumFractionDigits: 0,
  useGrouping: "always",
});
const tenth = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });

export const number = (value: number) => whole.format(value);

/** Seconds with one decimal, for a wait: "2,4". */
export const tenths = (milliseconds: number) => tenth.format(milliseconds / 1000);

/** A time next to the typical one: thousandths of a second say nothing to anybody. */
export function compared(time: number, pace: number): string {
  const ratio = time / pace;
  if (ratio < 0.92) return "più svelta del tuo passo";
  if (ratio < 1.08) return "al tuo passo";
  if (ratio < 1.35) return "un po’ più lenta del tuo passo";
  if (ratio < 1.7) return "una volta e mezza il tuo passo";
  if (ratio < 2.4) return "il doppio del tuo passo";
  return "più del doppio del tuo passo";
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
