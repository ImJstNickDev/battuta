/** Connects the typing engine of the app to the page of a stop. */
import { listen } from "../../src/engine/input";
import { type Mark, Typing, WRONG } from "../../src/engine/typing";
import type { Run, Stroke } from "./score";

/** The text on the screen. It only changes how letters look: a key press moves nothing. */
export interface Page {
  mark(index: number, mark: Mark): void;
  moveCaret(index: number): void;
  destroy(): void;
}

export interface Slip {
  readonly wanted: string;
  readonly typed: string;
  /** What has to be typed after it. */
  readonly next?: string | undefined;
}

export interface Session {
  readonly lines: readonly string[];
  readonly page: Page;
  /** Letters that have just arrived: the hands show them without waiting. */
  readonly fresh: ReadonlySet<string>;
  /** Milliseconds without a key press before the hands help with any other letter. */
  readonly patience: number;
  /** The character that the hands have to show, or nothing. */
  onneed(character: string | undefined): void;
  /** The first key press. */
  onbegin?(): void;
  onslip?(slip: Slip): void;
  /** Words typed without a mistake since the last one, and how much of the text is behind. */
  onword?(run: number, share: number): void;
  onfinish(run: Run): void;
}

/** Starts to listen. What it gives back ends the text before its last letter, or gives up. */
export function begin(
  field: HTMLTextAreaElement,
  session: Session,
): { finish: () => void; stop: () => void } {
  const { lines, page, fresh, patience } = session;
  const typing = new Typing(lines.join(" "), "flow");
  const strokes: Stroke[] = [];
  const lineEnds = new Set<number>();
  lines.reduce((start, line) => {
    lineEnds.add(start + line.length);
    return start + line.length + 1;
  }, 0);

  let hesitation: ReturnType<typeof setTimeout> | undefined;
  let shown: string | undefined;
  let run = 0;
  let clean = true;
  let over = false;

  const need = (character: string | undefined) => {
    if (character === shown) return;
    shown = character;
    session.onneed(character);
  };
  const moved = () => {
    clearTimeout(hesitation);
    page.moveCaret(typing.position);
    const next = typing.cells[typing.position];
    if (next !== undefined && fresh.has(next.toLowerCase())) return need(next);
    need(undefined);
    hesitation = setTimeout(() => need(next), patience);
  };
  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(hesitation);
    session.onfinish({ lines, strokes });
  };
  const erased = (cells: readonly number[], at: number) => {
    for (const index of cells) {
      strokes.push({ at, index });
      page.mark(index, typing.mark(index));
    }
    moved();
  };

  const stop = listen(field, {
    type(character, at) {
      if (over) return;
      // Many people end a line with Enter: it is as good as the space.
      const enter = character === "\n";
      if (enter && !lineEnds.has(typing.position)) return;
      const typed = enter ? " " : character;
      // The bar that opened the page, pressed twice, is not the first letter.
      if (typed === " " && strokes.length === 0) return;
      if (typing.finished) return;
      const index = typing.position;
      const changed = typing.type(typed);
      if (strokes.length === 0) session.onbegin?.();
      strokes.push({ at, index, typed });
      for (const cell of changed) page.mark(cell, typing.mark(cell));
      const wanted = typing.cells[index] ?? "";
      if (typing.mark(index) === WRONG) {
        clean = false;
        run = 0;
        session.onslip?.({ wanted, typed, next: typing.cells[index + 1] });
      }
      if (wanted === " " || typing.finished) {
        if (clean) run += 1;
        clean = true;
      }
      if (wanted === " " || typing.finished || run === 0) {
        session.onword?.(run, typing.position / typing.cells.length);
      }
      if (typing.finished) finish();
      else moved();
    },
    erase(at) {
      erased(typing.erase(), at);
    },
    eraseWord(at) {
      erased(typing.eraseWord(), at);
    },
  });
  moved();

  return {
    finish,
    stop() {
      over = true;
      clearTimeout(hesitation);
      stop();
      page.destroy();
    },
  };
}
