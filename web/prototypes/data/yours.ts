/** Turns a page really typed here into a learner like the simulated ones. */
import type { Learner } from "./learner";
import type { Report } from "./run";
import { compared, number } from "./words";

export function learnerFrom(report: Report): Learner {
  const all = [...report.letters.values()];
  const pace = all.reduce((sum, letter) => sum + letter.time, 0) / Math.max(1, all.length);
  const { costliest } = report;
  const points = report.keystrokes * Math.min(1, Math.max(0, (report.accuracy - 90) / 7));
  return {
    speed: report.speed,
    pace,
    letters: report.letters,
    pairs: new Map(
      costliest
        ? [[costliest.pair, { character: costliest.pair, time: costliest.time, sure: 0.93 }]]
        : [],
    ),
    today: costliest ? [costliest.pair] : [],
    headline: costliest
      ? `Adesso la coppia ${costliest.pair}: ti ha fermato più di tutte.`
      : "Una pagina è poca: scrivine un'altra.",
    detail: costliest
      ? `La seconda lettera arriva dopo ${compared(costliest.time, report.pace)}.`
      : "Per scegliere che cosa allenare servono più battute.",
    part: "Parte 3 di 5: testo mai visto",
    week: "Questa settimana un giorno su quattro.",
    level: `Livello ${number(Math.floor(Math.sqrt(points / 100)))}, Novizio`,
    trend: "È presto per dire se vai meglio: servono pagine di giorni diversi.",
    tomorrow: costliest ? `Domani ritrovi ${costliest.pair} dentro frasi vere.` : "",
  };
}
