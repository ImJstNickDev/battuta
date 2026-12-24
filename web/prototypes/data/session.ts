/** Connects the typing engine of the app to a page of a prototype. */
import { listen } from "../../src/engine/input";
import { type Mark, Typing, WRONG } from "../../src/engine/typing";
import type { Run, Stroke } from "./run";

/** A page that shows the text. Like `Surface`, but it is also told what was typed. */
export interface Page {
  mark(index: number, mark: Mark, typed?: string): void;
  moveCaret(index: number): void;
  destroy(): void;
}

export interface Slip {
  readonly wanted: string;
  readonly typed: string;
  /** What comes after it: nobody has to go back. */
  readonly next: string | undefined;
}

export interface Session {
  readonly lines: readonly string[];
  readonly page: Page;
  /** Letters just arrived: the guide comes before the hesitation. */
  readonly fresh: ReadonlySet<string>;
  /** For how many right strikes of each. After that it would only blink next to the text. */
  readonly help: number;
  /** Milliseconds without a key press before the guide shows up. */
  readonly patience: number;
  /** The character the guide has to show, or nothing. */
  onneed(character: string | undefined): void;
  /** The first key press. */
  onbegin?(): void;
  /** The first mistake of the page, and nothing again once the text has gone on. */
  onslip?(slip: Slip | undefined): void;
  onfinish(run: Run): void;
}

export function begin(field: HTMLTextAreaElement, session: Session): () => void {
  const { lines, page, fresh, help, patience } = session;
  const typing = new Typing(lines.join(" "));
  const strokes: Stroke[] = [];
  const lineEnds = new Set<number>();
  lines.reduce((start, line) => {
    lineEnds.add(start + line.length);
    return start + line.length + 1;
  }, 0);

  /** Right strikes of each new letter. */
  const known = new Map<string, number>();
  let hesitation: ReturnType<typeof setTimeout> | undefined;
  let shown: string | undefined;
  const need = (character: string | undefined) => {
    if (character === shown) return;
    shown = character;
    session.onneed(character);
  };
  let slipped: number | undefined;
  const moved = () => {
    clearTimeout(hesitation);
    if (slipped !== undefined && !(typing.position > slipped && typing.position < slipped + 4)) {
      session.onslip?.(undefined);
    }
    const next = typing.cells[typing.position];
    page.moveCaret(typing.position);
    const letter = next?.toLowerCase() ?? "";
    if (fresh.has(letter) && (known.get(letter) ?? 0) < help) return need(next);
    need(undefined);
    hesitation = setTimeout(() => need(next), patience);
  };

  const erased = (index: number, at: number) => {
    if (index < 0) return;
    strokes.push({ at, index });
    page.mark(index, typing.mark(index));
    moved();
  };

  const stop = listen(field, {
    type(character, at) {
      // Many people end a line with Enter: it is as good as the space.
      const enter = character === "\n";
      if (enter && !lineEnds.has(typing.position)) return;
      const typed = enter ? " " : character;
      // The bar that opened the page, pressed twice, is not the first letter.
      if (typed === " " && strokes.length === 0) return;
      const index = typing.type(typed);
      if (index < 0) return;
      if (strokes.length === 0) session.onbegin?.();
      strokes.push({ at, index, typed });
      page.mark(index, typing.mark(index), typed);
      const letter = typed.toLowerCase();
      if (typing.mark(index) !== WRONG) known.set(letter, (known.get(letter) ?? 0) + 1);
      if (slipped === undefined && typing.mark(index) === WRONG) {
        slipped = index;
        session.onslip?.({
          wanted: typing.cells[index] ?? "",
          typed,
          next: typing.cells[index + 1],
        });
      }
      moved();
      if (!typing.finished) return;
      clearTimeout(hesitation);
      session.onfinish({ lines, strokes });
    },
    erase(at) {
      erased(typing.erase(), at);
    },
    eraseWord(at) {
      for (const index of typing.eraseWord()) erased(index, at);
    },
  });
  moved();

  return () => {
    clearTimeout(hesitation);
    stop();
    page.destroy();
  };
}
