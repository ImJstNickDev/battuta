/** One thing to do, and it is about the largest loss: two would be forgotten. */
import type { Report } from "./run";
import { capital, compared } from "./words";

const LOSSES = [
  ["corrections", "le correzioni"],
  ["slow", "le coppie lente"],
  ["pauses", "le pause"],
] as const;

export function advice({ minute, costliest, pace }: Report): string {
  const losses = LOSSES.map(([loss, name]) => ({ loss, name, seconds: Math.round(minute[loss]) }))
    .filter(({ seconds }) => seconds > 0)
    .toSorted((a, b) => b.seconds - a.seconds);
  const [largest, ...others] = losses;
  if (!largest) return "Hai scritto di filato, senza tempo perso.";

  const { loss, name, seconds } = largest;
  const what = {
    corrections: "Domani parti un po’ più piano.",
    slow: costliest
      ? `La peggiore è ${costliest.pair}, ${compared(costliest.time, pace)}.`
      : "Domani le ritrovi dentro frasi vere.",
    pauses: "Prova a leggere una parola più avanti di quella che scrivi.",
  };
  const rest = others.map((other, index) =>
    index === 0
      ? `${capital(other.name)} ne prendono ${other.seconds}`
      : `${other.name} ${other.seconds}`,
  );
  return [
    `${capital(name)} ti costano più di tutto: ${seconds === 1 ? "un secondo" : `${seconds} secondi`} al minuto.`,
    what[loss],
    rest.length > 0 && `${rest.join(", ")}.`,
  ]
    .filter(Boolean)
    .join(" ");
}
