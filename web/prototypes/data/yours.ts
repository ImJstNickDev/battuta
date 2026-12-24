/** Learners made out of a page: the same person an hour later, and whoever typed here. */
import type { Learner } from "./learner";
import type { Report } from "./run";
import { compared, number } from "./words";

/** The home once the page of the day is typed: it says so, and asks for nothing. */
export function closing(learner: Learner, report: Report, typed: boolean): Learner {
  const { before, speed } = learner;
  const first = learner.letters.size === 0;
  return {
    ...learner,
    // The first page gives the first shapes; later, one page more changes nothing by itself.
    ...((typed || first) && drawnFrom(report)),
    // Whoever typed here has no past: the drawing only keeps the scale that it had.
    before: typed ? before && { speed: (report.speed * before.speed) / speed } : before,
    today: [],
    headline: "Per oggi hai finito.",
    detail: typed ? `${learner.tomorrow} Il disegno ora viene dalla tua pagina.` : learner.tomorrow,
    week: [learner.week[1], learner.week[1]],
    done: true,
  };
}

/** The next day of somebody who typed a page here, from that page alone. */
export function learnerFrom(report: Report): Learner {
  const { costliest, letters, pace } = report;
  const points = report.keystrokes * Math.min(1, Math.max(0, (report.accuracy - 90) / 7));
  const [before = "", after = ""] = costliest?.pair ?? "";
  const second = before === after ? `la seconda ${after}` : `la ${after} dopo la ${before}`;
  const week = "Questa settimana un giorno su quattro.";
  const tomorrow = costliest && `Domani ritrovi «${costliest.pair}» dentro frasi vere.`;
  return {
    ...drawnFrom(report),
    pairs: new Map(
      costliest && [
        [
          costliest.pair,
          {
            character: costliest.pair,
            time: costliest.time,
            sure: letters.get(costliest.pair.slice(1))?.sure ?? 0.9,
            share: letters.get(costliest.pair.slice(1))?.share ?? 1,
          },
        ],
      ],
    ),
    today: costliest ? [costliest.pair] : [],
    headline: costliest
      ? `Oggi la coppia «${costliest.pair}»: è quella che ti ha fermato di più.`
      : "Una pagina è poca: scrivine un’altra.",
    detail: costliest
      ? `Due lettere di fila: ${second} ti prende ${compared(costliest.time, pace)}.`
      : "Per scegliere che cosa allenare servono più battute.",
    part: "Parte 3 di 5: testo mai visto",
    road: "I tuoi dati vengono da una pagina sola.",
    week: [week, week],
    level: `Livello ${number(Math.max(1, Math.floor(Math.sqrt(points / 100))))}, Novizio`,
    tomorrow: tomorrow ?? "Domani una pagina nuova.",
  };
}

function drawnFrom({ letters, speed, pace }: Report): Pick<Learner, "letters" | "speed" | "pace"> {
  return { letters, speed, pace };
}
