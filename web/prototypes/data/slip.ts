/** What to say to a beginner about the first mistake of a page. */
import type { Slip } from "./session";

const name = (character: string) => (character === " " ? "lo spazio" : `la ${character}`);

export function aboutSlip({ wanted, typed, next }: Slip): string {
  const place = wanted === " " ? "dello spazio" : `della ${wanted}`;
  const back = "torna indietro con il tasto sopra Invio";
  const way =
    next === undefined ? `Per correggere, ${back}` : `Vai avanti con ${name(next)}, oppure ${back}`;
  return `Hai scritto ${name(typed)} al posto ${place}. ${way}.`;
}
