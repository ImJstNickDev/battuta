import { SpanSurface, type Surface } from "../src/engine/surface";
import { type Mark, UNTOUCHED, WRONG } from "../src/engine/typing";

/** Does nothing: what remains is the cost of the browser and of the machine. */
class BlankSurface implements Surface {
  mark(): void {}
  moveCaret(): void {}
  destroy(): void {}
}

/** One text node, coloured with the CSS Custom Highlight API. */
class HighlightSurface implements Surface {
  readonly #node: Text;
  readonly #offsets: number[] = [0];
  readonly #places: { x: number; y: number }[] = [];
  readonly #caret = document.createElement("i");
  readonly #typed = new Range();
  readonly #right = new Highlight(this.#typed);
  readonly #wrong = new Highlight();
  readonly #mistakes = new Map<number, Range>();

  constructor(host: HTMLElement, cells: readonly string[]) {
    this.#node = document.createTextNode(cells.join(""));
    this.#caret.className = "caret";
    host.replaceChildren(this.#node, this.#caret);
    for (const cell of cells) this.#offsets.push((this.#offsets.at(-1) ?? 0) + cell.length);

    const origin = host.getBoundingClientRect();
    cells.forEach((_, index) => {
      const box = this.#range(index).getBoundingClientRect();
      this.#places.push({ x: box.left - origin.left, y: box.top - origin.top });
    });
    this.#typed.setStart(this.#node, 0);
    this.#wrong.priority = 1;
    CSS.highlights.set("right", this.#right);
    CSS.highlights.set("wrong", this.#wrong);
  }

  #range(index: number): Range {
    const range = new Range();
    range.setStart(this.#node, this.#offsets[index] ?? 0);
    range.setEnd(this.#node, this.#offsets[index + 1] ?? 0);
    return range;
  }

  mark(index: number, mark: Mark): void {
    const typed = mark === UNTOUCHED ? index : index + 1;
    this.#typed.setEnd(this.#node, this.#offsets[typed] ?? 0);
    const old = this.#mistakes.get(index);
    if (old) {
      this.#wrong.delete(old);
      this.#mistakes.delete(index);
    }
    if (mark === WRONG) {
      const range = this.#range(index);
      this.#wrong.add(range);
      this.#mistakes.set(index, range);
    }
  }

  moveCaret(index: number): void {
    const place = this.#places[index];
    if (place) this.#caret.style.transform = `translate(${place.x}px, ${place.y}px)`;
  }

  destroy(): void {
    CSS.highlights.clear();
  }
}

/** Everything drawn by hand, one character at a time. */
class CanvasSurface implements Surface {
  readonly #cells: readonly string[];
  readonly #context: CanvasRenderingContext2D;
  readonly #places: { x: number; y: number; width: number }[] = [];
  readonly #marks: Mark[];
  readonly #line: number;
  #caret = 0;

  constructor(host: HTMLElement, cells: readonly string[]) {
    this.#cells = cells;
    this.#marks = cells.map(() => UNTOUCHED);
    const canvas = document.createElement("canvas");
    host.replaceChildren(canvas);
    const context = canvas.getContext("2d", { alpha: false, desynchronized: false });
    if (!context) throw new Error("no 2D canvas");
    this.#context = context;

    const style = getComputedStyle(host);
    const width = host.clientWidth;
    this.#line = Number.parseFloat(style.fontSize) * 1.6;
    context.font = style.font;
    let [x, y] = [0, 0];
    for (const word of cells.join("").split(/(?<=\s)/u)) {
      const size = context.measureText(word.trimEnd()).width;
      if (x + size > width) [x, y] = [0, y + this.#line];
      for (const character of word) {
        const advance = context.measureText(character).width;
        this.#places.push({ x, y, width: advance });
        x += advance;
      }
    }
    const height = y + this.#line;
    canvas.width = Math.ceil(width * devicePixelRatio);
    canvas.height = Math.ceil(height * devicePixelRatio);
    canvas.style.height = `${height}px`;
    context.scale(devicePixelRatio, devicePixelRatio);
    context.font = style.font;
    context.textBaseline = "middle";
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    cells.forEach((_, index) => this.#draw(index));
  }

  #draw(index: number): void {
    const place = this.#places[index];
    const cell = this.#cells[index];
    if (!place || cell === undefined) return;
    const mark = this.#marks[index];
    const context = this.#context;
    context.fillStyle = "#fff";
    context.fillRect(place.x, place.y, place.width, this.#line);
    context.fillStyle = mark === UNTOUCHED ? "#000" : mark === WRONG ? "#9c000a" : "#555";
    context.fillText(cell, place.x, place.y + this.#line / 2);
    if (mark === WRONG) context.fillRect(place.x, place.y + this.#line * 0.8, place.width, 3);
    if (index === this.#caret) {
      context.fillStyle = "#000";
      context.fillRect(place.x, place.y, 2, this.#line);
    }
  }

  mark(index: number, mark: Mark): void {
    this.#marks[index] = mark;
    this.#draw(index);
  }

  moveCaret(index: number): void {
    const old = this.#caret;
    this.#caret = index;
    this.#draw(old);
    this.#draw(index);
  }

  destroy(): void {}
}

export const SURFACES = {
  blank: BlankSurface,
  spans: SpanSurface,
  highlight: HighlightSurface,
  canvas: CanvasSurface,
} satisfies Record<string, new (host: HTMLElement, cells: readonly string[]) => Surface>;

export type SurfaceName = keyof typeof SURFACES;
