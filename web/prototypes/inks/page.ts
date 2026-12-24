import { CORRECTED, type Mark, RIGHT, UNTOUCHED, WRONG } from "../../src/engine/typing";
import type { Page } from "../data/session";

/**
 * Six lines of text, visible from start to end.
 *
 * The caret is a bar below the letter to type, open like a tray below a space.
 * What was typed fades. A mistake prints the wrong letter below the right one;
 * once corrected, only a hair stays there.
 */
export class InksPage implements Page {
  readonly #host: HTMLElement;
  readonly #cells: HTMLElement[] = [];
  readonly #caret = document.createElement("i");
  /** What was printed below the text, by position. */
  readonly #prints = new Map<number, HTMLElement>();
  readonly #resize: ResizeObserver;
  /** Middle of each letter, and top of its line. */
  #places: { x: number; y: number }[] = [];
  #position = 0;
  /** Top of the line that is being typed. */
  #row = Number.NaN;

  constructor(host: HTMLElement, lines: readonly (readonly string[])[]) {
    this.#host = host;
    this.#caret.className = "caret";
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
    cell.className = mark === UNTOUCHED ? "" : "done";
    if (mark === WRONG) this.#print(index, typed ?? "");
    const print = this.#prints.get(index);
    if (!print || mark === WRONG) return;
    if (mark === UNTOUCHED) print.className = "waiting";
    else if (mark === CORRECTED || mark === RIGHT) print.className = "settled";
  }

  moveCaret(index: number): void {
    this.#position = index;
    const place = this.#places[index];
    if (!place) return;
    const name = this.#cells[index]?.textContent === " " ? "caret tray" : "caret";
    if (this.#caret.className !== name) this.#caret.className = name;
    this.#caret.style.transform = `translate(${place.x}px, ${place.y}px)`;
    if (place.y === this.#row) return;
    // On a small window, or a magnified one, the page has to follow the hand.
    this.#row = place.y;
    this.#cells[index]?.scrollIntoView({ block: "nearest" });
  }

  destroy(): void {
    this.#resize.disconnect();
    this.#host.replaceChildren();
  }

  #print(index: number, typed: string): void {
    const print = this.#prints.get(index) ?? document.createElement("b");
    const space = typed === " ";
    print.className = space ? "misprint tray" : "misprint";
    print.textContent = space ? "" : typed;
    this.#prints.set(index, print);
    this.#place(index);
    if (!print.isConnected) this.#host.append(print);
  }

  #place(index: number): void {
    const print = this.#prints.get(index);
    const place = this.#places[index];
    if (print && place) print.style.transform = `translate(${place.x}px, ${place.y}px)`;
  }

  #measure(): void {
    this.#row = Number.NaN;
    const origin = this.#host.getBoundingClientRect();
    this.#places = this.#cells.map((cell) => {
      const { left, top, width } = cell.getBoundingClientRect();
      return { x: left + width / 2 - origin.left, y: top - origin.top };
    });
    for (const index of this.#prints.keys()) this.#place(index);
    this.moveCaret(this.#position);
  }
}
