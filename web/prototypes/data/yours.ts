/** Turns a page really typed here into a learner like the simulated ones. */
import type { Learner } from "./learner";
import type { Report } from "./run";
import { interval, number } from "./words";

export function learnerFrom(report: Report): Learner {
  const all = [...report.letters.values()];
  const pace = all.reduce((sum, letter) => sum + letter.time, 0) / Math.max(1, all.length);
  const { costliest } = report;
  const points = report.keystrokes * Math.min(1, Math.max(0, (report.accuracy - 90) / 7));
  return {
    speed: report.speed,
    pace,
    letters: report.letters,
    today: costliest ? Array.from(new Set(costliest.pair)) : [],
    headline: costliest
      ? `Adesso la coppia ${costliest.pair}: ti ha fermato più di tutte.`
      : "Una pagina è poca: scrivine un'altra.",
    detail: costliest
      ? `${interval(costliest.time)} a colpo, contro i ${interval(report.pace)} del tuo passo.`
      : "Per scegliere che cosa allenare servono più battute.",
    plan: [
      [1, "di riscaldamento"],
      [2, costliest ? `di frasi piene di ${costliest.pair}` : "di parole vere"],
      [6, "di testo mai visto"],
      [2, "di scatti veloci"],
      [1, "a ritmo comodo"],
    ],
    week: "Questa settimana un giorno su quattro.",
    level: `Livello ${number(Math.floor(Math.sqrt(points / 100)))}, Novizio`,
  };
}
