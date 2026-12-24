import { CORRECTED, type Mark, RIGHT, UNTOUCHED, WRONG } from "../../src/engine/typing";
import type { Page } from "../data/session";

/**
 * Six lines of text, visible from start to end.
 *
 * The caret is a bar as wide as the letter to type. A mistake turns the bar red
 * and prints the wrong letter below it; once corrected, only a thin bar stays.
 */
export class InksPage implements Page {
  readonly #host: HTMLElement;
  readonly #cells: HTMLElement[];
  readonly #caret = document.createElement("i");
  /** What was printed below the text, by position. */
  readonly #prints = new Map<number, HTMLElement>();
  readonly #resize: ResizeObserver;
  #places: { x: number; y: number; width: number }[] = [];
  #position = 0;

  constructor(host: HTMLElement, lines: readonly (readonly string[])[]) {
    this.#host = host;
    this.#caret.className = "caret";
    this.#cells = [];
    const rows = lines.map((cells) => {
      const row = document.createElement("p");
      for (const cell of cells) {
        const span = document.createElement("span");
        span.textContent = cell;
        this.#cells.push(span);
        row.append(span);
      }
      return row;
    });
    host.replaceChildren(...rows, this.#caret);
    this.#resize = new ResizeObserver(() => this.#measure());
    this.#resize.observe(host);
    void document.fonts.ready.then(() => this.#measure());
  }

  mark(index: number, mark: Mark, typed?: string): void {
    const cell = this.#cells[index];
    if (!cell) return;
    cell.className = mark === RIGHT || mark === CORRECTED ? "done" : "";
    if (mark === WRONG) this.#print(index, typed ?? "");
    else if (mark === CORRECTED) this.#settle(index);
    else if (mark === UNTOUCHED) this.#prints.get(index)?.classList.add("open");
  }

  moveCaret(index: number): void {
    this.#position = index;
    const place = this.#places[index];
    if (!place) return;
    this.#caret.style.transform = `translate(${place.x}px, ${place.y}px) scaleX(${place.width})`;
  }

  destroy(): void {
    this.#resize.disconnect();
    this.#host.replaceChildren();
  }

  #print(index: number, typed: string): void {
    const print = this.#prints.get(index) ?? document.createElement("b");
    print.className = typed === " " ? "blank" : "";
    print.textContent = typed === " " ? "" : typed;
    this.#prints.set(index, print);
    this.#place(index);
    if (!print.isConnected) this.#host.append(print);
  }

  #settle(index: number): void {
    const print = this.#prints.get(index);
    if (print) print.className = "settled";
  }

  #place(index: number): void {
    const print = this.#prints.get(index);
    const place = this.#places[index];
    if (!print || !place) return;
    print.style.width = `${place.width}px`;
    print.style.transform = `translate(${place.x}px, ${place.y}px)`;
  }

  #measure(): void {
    const origin = this.#host.getBoundingClientRect();
    this.#places = this.#cells.map((cell) => {
      const { left, top, width } = cell.getBoundingClientRect();
      return { x: left - origin.left, y: top - origin.top, width };
    });
    for (const index of this.#prints.keys()) this.#place(index);
    this.moveCaret(this.#position);
  }
}
