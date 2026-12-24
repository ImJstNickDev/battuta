import { characters, type Mark, UNTOUCHED, WRONG } from "../../src/engine/typing";
import type { Page } from "../data/session";

/** Rows in sight: the one just typed, the one to type, the next one. */
const ROWS = 3;

/**
 * The text of a stop. The letter to type stands on yellow, like the key to press; what
 * is typed steps back; a mistake is red and underlined. A key press only changes classes:
 * nothing moves until the row is over, and then the text goes up by one row.
 */
export class TextPage implements Page {
  readonly #sheet: HTMLElement;
  readonly #cells: HTMLElement[] = [];
  readonly #resize: ResizeObserver;
  /** Top of the row of each cell, in pixels from the top of the sheet. */
  #tops: number[] = [];
  #rows: number[] = [];
  #row = -1;
  #position = 0;

  constructor(sheet: HTMLElement, lines: readonly string[]) {
    this.#sheet = sheet;
    sheet.replaceChildren(
      ...lines.map((line, order) => {
        const paragraph = document.createElement("p");
        for (const character of characters(order < lines.length - 1 ? `${line} ` : line)) {
          const cell = document.createElement("span");
          cell.textContent = character;
          this.#cells.push(cell);
          paragraph.append(cell);
        }
        return paragraph;
      }),
    );
    this.#resize = new ResizeObserver(() => this.#measure());
    this.#resize.observe(sheet);
    this.#measure();
  }

  mark(index: number, mark: Mark): void {
    const cell = this.#cells[index];
    if (cell) cell.className = mark === UNTOUCHED ? "" : mark === WRONG ? "done wrong" : "done";
  }

  moveCaret(index: number): void {
    this.#cells[this.#position]?.classList.remove("now");
    this.#position = index;
    this.#cells[index]?.classList.add("now");
    this.#scroll();
  }

  destroy(): void {
    this.#resize.disconnect();
    this.#sheet.replaceChildren();
  }

  #measure(): void {
    this.#tops = this.#cells.map((cell) => cell.offsetTop);
    this.#rows = [...new Set(this.#tops)];
    this.#row = -1;
    this.#scroll();
  }

  #scroll(): void {
    const row = this.#rows.indexOf(this.#tops[this.#position] ?? 0);
    if (row === this.#row || row < 0) return;
    this.#row = row;
    const first = Math.max(0, Math.min(row - 1, this.#rows.length - ROWS));
    const top = (this.#rows[first] ?? 0) - (this.#rows[0] ?? 0);
    this.#sheet.style.transform = `translateY(${-top}px)`;
    // On a small window, or a magnified one, the page has to follow the hand.
    this.#cells[this.#position]?.scrollIntoView({ block: "nearest" });
  }
}
