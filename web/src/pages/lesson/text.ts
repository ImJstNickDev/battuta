import type { Surface } from "../../engine/surface";
import { characters, CORRECTED, isBlank, type Mark, WRONG } from "../../engine/typing";
import { calm, during, LEAN, type Point, trace } from "../../look/stairs";
import type { Glue } from "../../model";

/** Where a letter is: its left edge and its middle, in pixels, and its row. */
interface Place {
  readonly left: number;
  readonly middle: number;
  readonly row: number;
}

/** The ball jumps over every word: from its first letter to the first one of the next word. */
interface Word {
  readonly first: number;
  next: number;
}

/** What `Lines.svelte` draws. */
export interface Sheets {
  /** Three copies of the text, one above the other: the rows to come, the row to type, and the
   * same row once typed, which ends at the letter to type. */
  readonly later: HTMLElement;
  readonly lit: HTMLElement;
  readonly typed: HTMLElement;
  readonly ball: HTMLElement;
  /** Stands where a space, or Enter, has to be typed: there is no letter there to colour. */
  readonly gap: HTMLElement;
  readonly jumps: SVGElement;
}

interface Parts extends Sheets {
  /** Holds everything, and gives the type its size. */
  readonly frame: HTMLElement;
}

const svg = (name: "g" | "path") => document.createElementNS("http://www.w3.org/2000/svg", name);

/**
 * The text of a stop. Ink follows the letters typed, and the ball is above the next one. A key
 * press changes the shape of two cuts, the place of the ball, and the colour of a letter: none
 * of them takes room, so nothing else on the page has to be worked out again.
 */
export class TextPage implements Surface {
  readonly #parts: Parts;
  readonly #cells: readonly string[];
  readonly #lit: HTMLElement[] = [];
  readonly #typed: HTMLElement[] = [];
  readonly #words: Word[] = [];
  readonly #wordOf: number[] = [];
  /** Words with a mistake: there the ball rolls. */
  readonly #stumbled = new Set<number>();
  readonly #resize: ResizeObserver;
  readonly #online: ((line: number) => void) | undefined;
  /** The ball never jumps: something else moves it. */
  readonly #flat: boolean;
  #places: Place[] = [];
  #tops: number[] = [];
  /** The jumps of every row, and the one over each word. */
  #arcs: SVGElement[] = [];
  #arcOf: SVGElement[] = [];
  #row = -1;
  #position = 0;
  #band = 0;
  #rise = 0;

  /** `online` hears the line that has to be typed now, every time that it changes. */
  constructor(
    parts: Parts,
    lines: readonly string[],
    glue: Glue = " ",
    online?: (line: number) => void,
    flat = false,
  ) {
    this.#parts = parts;
    this.#flat = flat;
    this.#online = online;
    this.#cells = characters(lines.join(glue));
    this.#fill(parts.later, lines, glue, []);
    this.#fill(parts.lit, lines, glue, this.#lit);
    this.#fill(parts.typed, lines, glue, this.#typed);
    this.#cells.forEach((cell, index) => {
      if (!isBlank(cell) && (index === 0 || isBlank(this.#cells[index - 1]))) {
        const before = this.#words.at(-1);
        if (before) before.next = index;
        this.#words.push({ first: index, next: this.#cells.length });
      }
      this.#wordOf.push(Math.max(0, this.#words.length - 1));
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
   * What stands between two lines is typed too: it is at the end of the first one, as a space. The
   * copies are made in the same way, or a line too long for the window would break in other places.
   */
  #fill(sheet: HTMLElement, lines: readonly string[], glue: Glue, cells: HTMLElement[]): void {
    sheet.replaceChildren(
      ...lines.map((line, order) => {
        const paragraph = document.createElement("p");
        const text = order < lines.length - 1 && glue ? `${line} ` : line;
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
    frame.style.setProperty("--ems", ems.toFixed(2));
  }

  mark(index: number, mark: Mark): void {
    const wrong = mark === WRONG;
    this.#lit[index]?.classList.toggle("wrong", wrong);
    this.#typed[index]?.classList.toggle("wrong", wrong);
    this.#typed[index]?.classList.toggle("slipped", mark === CORRECTED);
    if (wrong) this.#stumble(index);
  }

  /** The ball strikes a letter that is not the one typed, and goes back to its place. */
  bump(index: number): void {
    this.#stumble(index);
    // The word has started again, and the letter is somewhere ahead.
    this.#lit[index]?.classList.add("wrong");
    if (calm()) return;
    this.#parts.ball.animate(
      [
        { translate: "0 0" },
        { translate: "0.1em 0.34em", scale: "1.12 0.84" },
        { translate: "-0.06em -0.12em" },
        { translate: "0 0" },
      ],
      { duration: 220, easing: "ease-out" },
    );
  }

  #stumble(index: number): void {
    const word = this.#wordOf[index] ?? 0;
    if (this.#stumbled.has(word)) return;
    this.#stumbled.add(word);
    this.#arcOf[word]?.classList.add("stumbled");
    this.#draw();
  }

  moveCaret(index: number): void {
    this.#lit[this.#position]?.classList.remove("now");
    this.#position = index;
    this.#lit[index]?.classList.add("now");
    const row = this.#places[index]?.row ?? this.#row;
    if (row !== this.#row) this.#turn(row);
    this.#draw();
  }

  /** Puts another ball above a letter. On another row than yours it is out of sight. */
  follow(ball: HTMLElement, index: number): void {
    const place = this.#places[Math.min(index, this.#places.length - 1)];
    if (!place) return;
    const here = place.row === this.#row;
    // Where a row ends the other one begins: there the ball must not fly over the text.
    ball.style.transitionDuration = here && ball.style.visibility !== "hidden" ? "" : "0s";
    ball.style.visibility = here ? "" : "hidden";
    ball.style.transform = `translateX(${place.middle}px)`;
  }

  destroy(): void {
    this.#resize.disconnect();
    const { later, lit, typed, jumps } = this.#parts;
    for (const part of [later, lit, typed, jumps]) part.replaceChildren();
  }

  /** Reads every position at once, so that typing never has to ask for one. */
  #measure(): void {
    const { frame, lit, ball, jumps } = this.#parts;
    this.#band = lit.parentElement?.clientHeight ?? 0;
    this.#rise = this.#flat || calm() ? 0 : ball.offsetHeight;
    this.#tops = [];
    this.#places = this.#lit.map((cell) => {
      const { offsetTop: top, offsetLeft: left, offsetWidth: width } = cell;
      // A character of another typeface stands a little higher, or lower, in the same row.
      if (top - (this.#tops.at(-1) ?? -Infinity) > this.#band / 2) this.#tops.push(top);
      return { left, middle: left + width / 2, row: this.#tops.length - 1 };
    });
    this.#arcs = this.#tops.map(() => svg("g"));
    this.#arcOf = this.#words.map((_, word) => {
      const path = svg("path");
      const row = this.#rowOf(word);
      path.setAttribute("d", trace(...this.#endsOf(word), this.#rise));
      path.classList.toggle("stumbled", this.#stumbled.has(word));
      this.#arcs[row]?.append(path);
      return path;
    });
    jumps.replaceChildren(...this.#arcs);
    frame.style.setProperty("--rows", String(this.#tops.length));
    this.#turn(this.#places[this.#position]?.row ?? 0);
    this.#draw();
  }

  /** Brings a row into the light, with its jumps. */
  #turn(row: number): void {
    this.#row = row;
    const { later, lit, typed } = this.#parts;
    const line = this.#lit[this.#position]?.parentElement ?? null;
    const order = line ? Array.prototype.indexOf.call(lit.children, line) : 0;
    const up = (this.#tops[0] ?? 0) - (this.#tops[row] ?? 0);
    for (const sheet of [later, lit, typed]) {
      sheet.style.transform = `translateY(${up}px)`;
      // Of a long text only the lines in sight are painted.
      const most = sheet === later ? order + 4 : order;
      Array.from(sheet.children, (one, at) =>
        one.classList.toggle("away", at < order || at > most),
      );
    }
    this.#arcs.forEach((arcs, at) => arcs.classList.toggle("on", at === row));
    // The white ends with the row, so the ink can cover all of it.
    const end =
      this.#endOf(this.#places.findLastIndex((place) => place.row === row)) + this.#band / 5;
    const strip = lit.parentElement;
    if (strip) {
      strip.style.clipPath = `polygon(-100vw 0, ${end}px 0, ${end + LEAN * this.#band}px 100%, -100vw 100%)`;
      // On a small window, or a magnified one, the page has to follow the hand. The letter
      // itself is still on its way to the strip.
      strip.scrollIntoView({ block: "nearest" });
    }
    this.#online?.(order);
  }

  #rowOf = (word: number): number => this.#places[this.#words[word]?.first ?? 0]?.row ?? 0;

  /** The two ends of the jump over a word. */
  #endsOf(word: number): [from: Point, to: Point] {
    const { first = 0, next = 0 } = this.#words[word] ?? {};
    const from = this.#places[first];
    const to = this.#places[next];
    // The last word of a row jumps out of it, and not to the indentation of the next one.
    let last = next - 1;
    while (last > first && this.#places[last]?.row !== from?.row) last -= 1;
    const end = to && to.row === from?.row ? to.middle : this.#endOf(last);
    return [
      [from?.middle ?? 0, 0],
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
    const cell = this.#cells[this.#position];
    gap.classList.toggle("here", isBlank(cell));
    gap.classList.toggle("enter", cell === "\n");
    jumps.style.clipPath = `inset(-100vh calc(100% - ${middle}px) -100vh -100vw)`;
  }

  /** The letters typed carry the ball over the word. */
  #heightAt(x: number): number {
    const word = this.#wordOf[this.#position] ?? 0;
    if (this.#stumbled.has(word) || this.#rowOf(word) !== this.#row) return 0;
    const [from, to] = this.#endsOf(word);
    // The ball may stand on the indentation, before its first word.
    const share = (x - from[0]) / Math.max(1, to[0] - from[0]);
    return share > 0 ? during(from, to, this.#rise, share)[1] : 0;
  }
}
