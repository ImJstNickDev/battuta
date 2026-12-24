import { CORRECTED, type Mark, RIGHT, UNTOUCHED, WRONG } from "./typing";

/** Shows a text being typed. Every call must be cheap: it runs on each key press. */
export interface Surface {
  mark(index: number, mark: Mark): void;
  moveCaret(index: number): void;
  destroy(): void;
}

const CLASS_NAMES: Record<Mark, string> = {
  [UNTOUCHED]: "",
  [RIGHT]: "right",
  [WRONG]: "wrong",
  [CORRECTED]: "corrected",
};

/**
 * One element per character and a caret on top.
 *
 * A key press changes the class of one element and the transform of the caret.
 * As long as the classes only change colours and decorations, the browser
 * repaints a few pixels and never computes the layout again.
 */
export class SpanSurface implements Surface {
  readonly #host: HTMLElement;
  readonly #cells: HTMLSpanElement[];
  readonly #caret: HTMLElement;
  readonly #places: { x: number; y: number }[] = [];
  readonly #resize: ResizeObserver;
  #index = 0;
  /** Top of the line that the caret is on. */
  #line = Number.NaN;

  constructor(host: HTMLElement, cells: readonly string[]) {
    this.#host = host;
    this.#cells = cells.map((cell) => {
      const span = document.createElement("span");
      span.textContent = cell;
      return span;
    });
    this.#caret = document.createElement("i");
    this.#caret.className = "caret";
    host.replaceChildren(...this.#cells, this.#caret);

    // The first call comes on its own, right after the first layout.
    this.#resize = new ResizeObserver(() => this.#measure());
    this.#resize.observe(host);
    void document.fonts.ready.then(() => this.#measure());
  }

  mark(index: number, mark: Mark): void {
    const cell = this.#cells[index];
    if (cell) cell.className = CLASS_NAMES[mark];
  }

  moveCaret(index: number): void {
    this.#index = index;
    const place = this.#places[index];
    if (!place) return;
    this.#caret.style.transform = `translate(${place.x}px, ${place.y}px)`;
    if (place.y === this.#line) return;
    // On a small window, or a magnified one, the page has to follow the hand.
    this.#line = place.y;
    (this.#cells[index] ?? this.#caret).scrollIntoView({ block: "nearest" });
  }

  destroy(): void {
    this.#resize.disconnect();
    this.#host.replaceChildren();
  }

  /** Reads every position at once, so that typing never has to ask for one. */
  #measure(): void {
    const origin = this.#host.getBoundingClientRect();
    const boxes = this.#cells.map((cell) => cell.getBoundingClientRect());
    const last = boxes.at(-1);
    if (!last) return;
    this.#places.length = 0;
    for (const box of boxes)
      this.#places.push({ x: box.left - origin.left, y: box.top - origin.top });
    // Where the caret rests when the text is over.
    this.#places.push({ x: last.right - origin.left, y: last.top - origin.top });
    this.#caret.style.height = `${last.height}px`;
    this.#line = Number.NaN;
    this.moveCaret(this.#index);
  }
}
