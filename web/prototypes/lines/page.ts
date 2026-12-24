import { CORRECTED, type Mark, RIGHT, UNTOUCHED, WRONG } from "../../src/engine/typing";
import type { Page } from "../data/session";

/**
 * The line comes in from the edge of the window, runs under the words and turns
 * up in front of the next letter: that turn is the caret. A mistake turns the
 * letter into a solid block and cuts the line; a correction leaves a joint.
 */
export class LinesPage implements Page {
  readonly #host: HTMLElement;
  readonly #cells: HTMLElement[] = [];
  readonly #rows: HTMLElement[];
  readonly #rowOf: number[] = [];
  readonly #line = document.createElement("i");
  readonly #marks = new Map<number, HTMLElement>();
  readonly #resize: ResizeObserver;
  #places: { x: number; y: number; width: number }[] = [];
  #position = 0;
  #row = 0;
  #arrival: Animation | undefined;

  constructor(host: HTMLElement, lines: readonly (readonly string[])[]) {
    this.#host = host;
    this.#line.className = "line";
    this.#rows = lines.map((cells, row) => {
      const paragraph = document.createElement("p");
      for (const cell of cells) {
        const span = document.createElement("span");
        span.textContent = cell;
        this.#cells.push(span);
        this.#rowOf.push(row);
        paragraph.append(span);
      }
      return paragraph;
    });
    host.replaceChildren(...this.#rows, this.#line);
    this.#resize = new ResizeObserver(() => this.#measure());
    this.#resize.observe(host);
    void this.#arrive();
  }

  /** The line comes in and stops in front of the first letter. */
  async #arrive(): Promise<void> {
    await document.fonts.ready;
    this.#measure();
    if (this.#position > 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    this.#arrival = this.#line.animate(
      { transform: ["translateX(-24rem)", "translateX(0)"] },
      { duration: 420, easing: "cubic-bezier(0.15, 0.8, 0.2, 1)", composite: "add" },
    );
  }

  mark(index: number, mark: Mark, typed?: string): void {
    const cell = this.#cells[index];
    if (!cell) return;
    cell.className = mark === WRONG ? "wrong" : mark === UNTOUCHED ? "" : "done";
    if (mark === WRONG) this.#cut(index, typed ?? "");
    else if (mark === CORRECTED) this.#join(index);
    else if (mark === RIGHT) return;
  }

  moveCaret(index: number): void {
    this.#position = index;
    // Whoever is already typing does not wait for a line to arrive.
    if (index > 0) this.#arrival?.cancel();
    const row = this.#rowOf[index] ?? this.#rows.length - 1;
    if (row !== this.#row) {
      // A finished line of text keeps a thin line, up to its last letter.
      this.#rows.forEach((paragraph, order) => paragraph.classList.toggle("done", order < row));
      this.#row = row;
    }
    const place = this.#places[index];
    if (place) this.#line.style.transform = `translate(${place.x}px, ${place.y}px)`;
  }

  destroy(): void {
    this.#resize.disconnect();
    this.#host.replaceChildren();
  }

  #cut(index: number, typed: string): void {
    const mark = this.#marks.get(index) ?? document.createElement("b");
    mark.className = typed === " " ? "cut blank" : "cut";
    mark.textContent = typed === " " ? "" : typed;
    this.#marks.set(index, mark);
    this.#place(index);
    if (!mark.isConnected) this.#host.append(mark);
  }

  #join(index: number): void {
    const mark = this.#marks.get(index);
    if (mark) mark.className = "joint";
  }

  #place(index: number): void {
    const mark = this.#marks.get(index);
    const place = this.#places[index];
    if (!mark || !place) return;
    mark.style.width = `${place.width}px`;
    mark.style.transform = `translate(${place.x}px, ${place.y}px)`;
  }

  #measure(): void {
    const origin = this.#host.getBoundingClientRect();
    this.#places = this.#cells.map((cell) => {
      const { left, top, width } = cell.getBoundingClientRect();
      return { x: left - origin.left, y: top - origin.top, width };
    });
    for (const index of this.#marks.keys()) this.#place(index);
    this.moveCaret(this.#position);
  }
}
