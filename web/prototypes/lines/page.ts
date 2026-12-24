import { CORRECTED, type Mark, UNTOUCHED, WRONG } from "../../src/engine/typing";
import type { Page } from "../data/session";
import { SLANT } from "./geometry";

/** What is as wide as a hundred pixels before it takes the width of its letter. */
const HUNDRED = 100;
/** A caret below an i has to be found as easily as one below an m. In type sizes. */
const NARROWEST = 0.42;

/**
 * The line comes in from the edge of the window and runs under the words. It ends
 * with the caret, the step that belongs to the letter to type: thicker, in the
 * colour of the finger, leaning like every line. A space has a sign of its own.
 *
 * The line breaks at a mistake, with the letter that was typed in the gap; a
 * correction closes it with a dot. What was typed keeps a thin line.
 */
export class LinesPage implements Page {
  readonly #host: HTMLElement;
  readonly #cells: HTMLElement[] = [];
  readonly #rows: HTMLElement[];
  readonly #line = document.createElement("i");
  readonly #caret = document.createElement("i");
  readonly #marks = new Map<number, HTMLElement>();
  readonly #resize: ResizeObserver;
  #places: { x: number; y: number; width: number }[] = [];
  /** The least width of the caret, in pixels. */
  #least = 0;
  #position = 0;
  /** Top of the line that is being typed. */
  #row = Number.NaN;
  #arrivals: Animation[] = [];

  constructor(host: HTMLElement, lines: readonly (readonly string[])[]) {
    this.#host = host;
    this.#line.className = "line";
    this.#caret.className = "line caret";
    this.#rows = lines.map((cells) => {
      const paragraph = document.createElement("p");
      for (const cell of cells) {
        const span = document.createElement("span");
        span.textContent = cell;
        this.#cells.push(span);
        paragraph.append(span);
      }
      return paragraph;
    });
    host.replaceChildren(...this.#rows, this.#line, this.#caret);
    this.#resize = new ResizeObserver(() => this.#measure());
    this.#resize.observe(host);
    void this.#arrive();
  }

  /** The line comes in and stops in front of the first letter. */
  async #arrive(): Promise<void> {
    await document.fonts.ready;
    this.#measure();
    if (this.#position > 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    this.#arrivals = [this.#line, this.#caret].map((part) =>
      part.animate(
        { translate: ["-24rem", "0"] },
        { duration: 420, easing: "cubic-bezier(0.15, 0.8, 0.2, 1)" },
      ),
    );
  }

  mark(index: number, mark: Mark, typed?: string): void {
    const cell = this.#cells[index];
    if (!cell) return;
    cell.className = mark === UNTOUCHED ? "" : "done";
    if (mark === WRONG) this.#cut(index, typed ?? "");
    const sign = this.#marks.get(index);
    if (sign && mark === UNTOUCHED) sign.className = "waiting";
    if (sign && mark === CORRECTED) sign.className = "joint";
  }

  moveCaret(index: number): void {
    this.#position = index;
    // Whoever is already typing does not wait for a line to arrive.
    if (index > 0) for (const arrival of this.#arrivals.splice(0)) arrival.cancel();
    const place = this.#places[index];
    const cell = this.#cells[index];
    if (!place || !cell) return;
    const { x, y } = place;
    const width = Math.max(this.#least, place.width);
    const left = x + (place.width - width) / 2;
    this.#line.style.transform = `translate(${left}px, ${y}px)`;
    // The slant comes after the scale: it is the same for every width.
    this.#caret.style.transform = `translate(${left}px, ${y}px) skewX(${SLANT}deg) scaleX(${width / HUNDRED})`;
    this.#caret.classList.toggle("blank", cell.textContent === " ");
    if (y === this.#row) return;
    // On a small window, or a magnified one, the page has to follow the hand.
    this.#row = y;
    cell.scrollIntoView({ block: "nearest" });
    const current = this.#rows.findIndex((row) => row === cell.parentElement);
    this.#rows.forEach((row, order) => row.classList.toggle("typed", order < current));
  }

  destroy(): void {
    this.#resize.disconnect();
    this.#host.replaceChildren();
  }

  #cut(index: number, typed: string): void {
    const sign = this.#marks.get(index) ?? document.createElement("b");
    const space = typed === " ";
    sign.className = space ? "cut blank" : "cut";
    sign.textContent = space ? "" : typed;
    this.#marks.set(index, sign);
    this.#place(index);
    if (!sign.isConnected) this.#host.append(sign);
  }

  #place(index: number): void {
    const sign = this.#marks.get(index);
    const place = this.#places[index];
    if (!sign || !place) return;
    sign.style.transform = `translate(${place.x + place.width / 2}px, ${place.y}px)`;
  }

  #measure(): void {
    this.#row = Number.NaN;
    const { fontSize, lineHeight } = getComputedStyle(this.#host);
    this.#least = NARROWEST * parseFloat(fontSize);
    const row = parseFloat(lineHeight);
    const origin = this.#host.getBoundingClientRect();
    this.#places = this.#cells.map((cell) => {
      const { left, top, width, height } = cell.getBoundingClientRect();
      // A cell is as high as its typeface says, but always in the middle of its row.
      return { x: left - origin.left, y: top + (height - row) / 2 - origin.top, width };
    });
    for (const index of this.#marks.keys()) this.#place(index);
    this.moveCaret(this.#position);
  }
}
