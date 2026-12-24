import { characters, type Mark, WRONG } from "../../src/engine/typing";
import type { Page } from "../data/session";
import { during, LEAN, type Point, trace } from "./stairs";

/** Where a letter is: its left edge and its middle, in pixels, and its row. */
interface Place {
  readonly left: number;
  readonly middle: number;
  readonly row: number;
}

/** The ball jumps over every word: from its first letter to the first one of the next word. */
interface Word {
  readonly first: number;
  readonly next: number;
}

export interface Parts {
  /** Holds everything, and gives the type its size. */
  readonly frame: HTMLElement | null;
  /** Three copies of the text, one above the other: the rows to come, the row to type, and the
   * same row once typed, which ends at the letter to type. */
  readonly later: HTMLElement;
  readonly lit: HTMLElement;
  readonly typed: HTMLElement;
  readonly ball: HTMLElement;
  /** Stands where a space has to be typed: there is no letter there to colour. */
  readonly gap: HTMLElement;
  readonly jumps: SVGElement;
}

/**
 * The text of a stop. Ink follows the letters typed, and the ball is above the next one. A key
 * press changes the shape of two cuts, the place of the ball, and the colour of a letter: none
 * of them takes room, so nothing else on the page has to be worked out again.
 */
export class TextPage implements Page {
  readonly #parts: Parts;
  readonly #lit: HTMLElement[] = [];
  readonly #typed: HTMLElement[] = [];
  readonly #words: Word[] = [];
  readonly #wordOf: number[] = [];
  /** Words with a mistake: there the ball rolls. */
  readonly #stumbled = new Set<number>();
  readonly #resize: ResizeObserver;
  #places: Place[] = [];
  #tops: number[] = [];
  #row = -1;
  #position = 0;
  #band = 0;
  #rise = 0;

  constructor(parts: Parts, lines: readonly string[]) {
    this.#parts = parts;
    this.#fill(parts.later, lines, []);
    this.#fill(parts.lit, lines, this.#lit);
    this.#fill(parts.typed, lines, this.#typed);
    let first = 0;
    this.#lit.forEach((cell, index) => {
      this.#wordOf.push(this.#words.length);
      if (cell.textContent !== " " && index < this.#lit.length - 1) return;
      this.#words.push({ first, next: index + 1 });
      first = index + 1;
    });
    this.#resize = new ResizeObserver(() => this.#measure());
    this.#resize.observe(parts.lit);
    this.#settle();
    // Measuring asks for the typeface. If it was still to come, its letters have other widths.
    void document.fonts.ready.then(() => this.#lit[0]?.isConnected && this.#settle());
  }

  #settle(): void {
    this.#fit();
    this.#measure();
  }

  /**
   * The space between two lines is typed too: it stands at the end of the first one. The copies
   * are made in the same way, or a line too long for the window would break in different places.
   */
  #fill(sheet: HTMLElement, lines: readonly string[], cells: HTMLElement[]): void {
    sheet.replaceChildren(
      ...lines.map((line, order) => {
        const paragraph = document.createElement("p");
        const text = order < lines.length - 1 ? `${line} ` : line;
        for (const character of characters(text)) {
          const cell = document.createElement("span");
          cell.textContent = character;
          cells.push(cell);
          paragraph.append(cell);
        }
        return paragraph;
      }),
    );
  }

  /** The longest line decides how large the type can be. Its letters know how long it is, in ems. */
  #fit(): void {
    const { frame, lit } = this.#parts;
    const lengths = Array.from(lit.children, (line) =>
      Array.from(line.children, (cell) => cell.getBoundingClientRect().width).reduce(
        (sum, width) => sum + width,
        0,
      ),
    );
    const ems = Math.max(...lengths) / Number.parseFloat(getComputedStyle(lit).fontSize);
    frame?.style.setProperty("--ems", ems.toFixed(2));
  }

  mark(index: number, mark: Mark): void {
    this.#typed[index]?.classList.toggle("wrong", mark === WRONG);
    if (mark !== WRONG) return;
    const word = this.#wordOf[index] ?? 0;
    this.#stumbled.add(word);
    this.#parts.jumps.querySelector(`[data-word="${word}"]`)?.classList.add("stumbled");
  }

  moveCaret(index: number): void {
    this.#lit[this.#position]?.classList.remove("now");
    this.#position = index;
    this.#lit[index]?.classList.add("now");
    const row = this.#places[index]?.row ?? this.#row;
    if (row !== this.#row) this.#turn(row);
    this.#draw();
  }

  destroy(): void {
    this.#resize.disconnect();
    const { later, lit, typed, jumps } = this.#parts;
    for (const part of [later, lit, typed, jumps]) part.replaceChildren();
  }

  #measure(): void {
    const { lit, ball } = this.#parts;
    const tops = this.#lit.map((cell) => cell.offsetTop);
    this.#tops = [...new Set(tops)];
    this.#places = this.#lit.map((cell, index) => ({
      left: cell.offsetLeft,
      middle: cell.offsetLeft + cell.offsetWidth / 2,
      row: this.#tops.indexOf(tops[index] ?? 0),
    }));
    this.#band = lit.parentElement?.clientHeight ?? 0;
    this.#rise = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ball.offsetHeight;
    this.#turn(this.#places[this.#position]?.row ?? 0);
    this.#draw();
  }

  /** Brings a row into the light, with its jumps still to be seen. */
  #turn(row: number): void {
    this.#row = row;
    const { later, lit, typed, jumps } = this.#parts;
    const up = (this.#tops[0] ?? 0) - (this.#tops[row] ?? 0);
    for (const sheet of [later, lit, typed]) sheet.style.transform = `translateY(${up}px)`;
    // The white ends with the row, so the ink can cover all of it.
    const end =
      this.#endOf(this.#places.findLastIndex((place) => place.row === row)) + this.#band / 5;
    const strip = lit.parentElement;
    if (strip)
      strip.style.clipPath = `polygon(-100vw 0, ${end}px 0, ${end + LEAN * this.#band}px 100%, -100vw 100%)`;
    jumps.replaceChildren(
      ...this.#words.flatMap((_, word) => {
        const ends = this.#endsOf(word);
        if (!ends) return [];
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.dataset.word = String(word);
        path.setAttribute("d", trace(...ends, this.#rise));
        return [path];
      }),
    );
    // On a small window, or a magnified one, the page has to follow the hand.
    this.#lit[this.#position]?.scrollIntoView({ block: "nearest" });
  }

  /** The two ends of the jump over a word, if the word is in this row. */
  #endsOf(word: number): [from: Point, to: Point] | undefined {
    const { first = 0, next = 0 } = this.#words[word] ?? {};
    const from = this.#places[first];
    if (!from || from.row !== this.#row) return undefined;
    const to = this.#places[next];
    // The last word of a row jumps out of it.
    const end = to?.row === this.#row ? to.middle : this.#endOf(next - 1);
    return [
      [from.middle, 0],
      [end, 0],
    ];
  }

  #endOf(index: number): number {
    const { left = 0, middle = 0 } = this.#places[index] ?? {};
    return 2 * middle - left;
  }

  #draw(): void {
    const { typed, ball, gap, jumps } = this.#parts;
    const place = this.#places[this.#position];
    const left = place?.left ?? this.#endOf(this.#places.length - 1);
    const middle = place?.middle ?? left;
    // Between two letters the ink is cut straight: what leans would go through one of them.
    const ink = typed.parentElement;
    if (ink)
      ink.style.clipPath =
        this.#position > 0 ? `inset(0 calc(100% - ${left}px) 0 -100vw)` : "inset(0 100% 0 0)";
    ball.style.transform = `translate(${middle}px, ${this.#heightAt(middle)}px)`;
    gap.style.transform = `translateX(${middle}px)`;
    gap.classList.toggle("here", this.#lit[this.#position]?.textContent === " ");
    jumps.style.clipPath = `inset(-100vh calc(100% - ${middle}px) -100vh -100vw)`;
  }

  /** The letters typed carry the ball over the word. */
  #heightAt(x: number): number {
    const word = this.#wordOf[this.#position] ?? 0;
    const [from, to] = this.#endsOf(word) ?? [];
    if (!from || !to || this.#stumbled.has(word)) return 0;
    return during(from, to, this.#rise, (x - from[0]) / Math.max(1, to[0] - from[0]))[1];
  }
}
