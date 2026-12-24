/** A typed line in words, for whoever cannot see how it was drawn. */
import { cellsOf, type Line, type Report } from "./run";
import { number } from "./words";

export function spoken({ text, start, times, seconds }: Line, { slips, pace }: Report): string {
  const cells = cellsOf([text]);
  /** "la o di grigio", or "lo spazio dopo grigio". */
  const place = (index: number) => {
    const before = cells.slice(0, index).join("").split(" ").at(-1) ?? "";
    if (cells[index] === " ") return `lo spazio dopo ${before}`;
    const after = cells.slice(index).join("").split(" ")[0] ?? "";
    return `la ${cells[index] ?? ""} di ${before}${after}`;
  };

  const facts = [`${text} In ${number(seconds)} secondi.`];
  cells.forEach((_, index) => {
    const slip = slips.get(start + index);
    if (!slip) return;
    const typed = slip.typed === " " ? "lo spazio" : `la ${slip.typed}`;
    facts.push(
      slip.corrected
        ? `Hai corretto ${place(index)}.`
        : `Hai scritto ${typed} invece di scrivere ${place(index)}.`,
    );
  });
  const longest = Math.max(...times);
  if (longest > 2 * pace) facts.push(`Ti ha fermato ${place(times.indexOf(longest))}.`);
  return facts.join(" ");
}
