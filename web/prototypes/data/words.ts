/** Numbers the way a person would say them, in Italian. */
const whole = new Intl.NumberFormat("it-IT", {
  maximumFractionDigits: 0,
  useGrouping: "always",
});
const tenth = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });

export const number = (value: number) => whole.format(value);

export function duration(seconds: number): string {
  const all = Math.round(seconds);
  const minutes = Math.floor(all / 60);
  const rest = all % 60;
  const parts = [
    minutes > 0 && (minutes === 1 ? "1 minuto" : `${minutes} minuti`),
    (rest > 0 || minutes === 0) && (rest === 1 ? "1 secondo" : `${rest} secondi`),
  ];
  return parts.filter(Boolean).join(" e ");
}

/** "0,8 secondi" for slow letters, "240 millisecondi" for quick ones. */
export function interval(milliseconds: number): string {
  if (milliseconds < 600) return `${whole.format(Math.round(milliseconds / 5) * 5)} millisecondi`;
  const seconds = tenth.format(milliseconds / 1000);
  return seconds === "1" ? "1 secondo" : `${seconds} secondi`;
}
