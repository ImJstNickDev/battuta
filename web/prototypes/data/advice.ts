/** What a page has to say: how today's letters went, then one thing to do. */
import type { Learner } from "./learner";
import type { Report } from "./run";
import { called, capital, compared } from "./words";

/** The home asked for something: the results answer that first. */
export function outcome(learner: Learner, { lines, letters, pairs, pace }: Report): string {
  const { today } = learner;
  if (today.length > 1) {
    const words = lines.flatMap(({ text }) => text.split(" ")).length;
    return `Hai scritto ${words} parole vere con sei lettere.`;
  }
  const [name = ""] = today;
  const time = name.length > 1 ? pairs.get(name) : letters.get(name)?.time;
  if (time === undefined) return "";
  return time > 1.2 * pace
    ? `${capital(called(name))} ti prende ancora ${compared(time, pace)}.`
    : `${capital(called(name))} ormai va come le altre.`;
}

/** Only the largest loss: two pieces of advice would both be forgotten. */
export function advice(learner: Learner, { minute, costliest, pace }: Report): string {
  const [loss, seconds] = (["corrections", "slow", "pauses"] as const)
    .map((name) => [name, Math.round(minute[name])] as const)
    .reduce((largest, next) => (next[1] > largest[1] ? next : largest));
  if (seconds < 4) return "Hai scritto quasi di filato: le esitazioni costano pochissimo.";

  const cost = `ti costano più di tutto, ${seconds} secondi al minuto`;
  if (loss === "corrections") return `Le correzioni ${cost}: prova a partire un po’ più piano.`;
  if (loss === "pauses") {
    const lesson = learner.letters.size === 0;
    return `Le pause ${cost}: ${
      lesson
        ? "quando ti fermi, cerca la lettera nel disegno, non sui tasti"
        : "prova a leggere una parola più avanti di quella che scrivi"
    }.`;
  }
  if (!costliest || learner.today.includes(costliest.pair)) return `Le lettere lente ${cost}.`;
  const { pair, time } = costliest;
  return `Le lettere lente ${cost}. ${capital(called(pair))}, due di fila, ti prende ${compared(time, pace)}.`;
}
