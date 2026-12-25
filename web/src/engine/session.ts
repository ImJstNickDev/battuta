/** Joins the keyboard, the text and the screen, with no framework in between. */
import params from "../../../shared/params.json";
import { ERASE, ERASE_WORD, type Glue, type Manner, speedOf, type Stroke } from "../model";
import { clockGrain } from "./clock";
import { listen } from "./input";
import type { Surface } from "./surface";
import { characters, CORRECTED, type Deed, isBlank, RIGHT, Typing } from "./typing";

export interface Slip {
  /** Where it was: the ball may be elsewhere by now, when the word starts again. */
  readonly cell: number;
  readonly wanted: string;
  readonly typed: string;
  /** What has to be typed after it. */
  readonly next?: string;
  /** The ball did not move: it waits for the right key. */
  readonly held: boolean;
}

/** What was typed, ready to become a run. */
export interface Typed {
  readonly strokes: readonly Stroke[];
  /** Unix time of the first press, in milliseconds, or 0 when nothing was typed. */
  readonly at: number;
  /** Precision of the clock, in milliseconds. */
  readonly grain: number;
}

export interface Session {
  readonly lines: readonly string[];
  readonly glue?: Glue;
  readonly manner?: Manner;
  /** Draws the cells of `new Typing(lines.join(glue), manner, glue)`. No layout on a key press. */
  readonly page: Surface;
  /** The key that types a character of the text which this keyboard does not have. */
  readonly instead?: ReadonlyMap<string, string>;
  /** Letters that have just arrived: the hands show them without waiting. */
  readonly fresh: ReadonlySet<string>;
  /** Milliseconds without a key press before the hands help with any other letter: 0 to help
   * always, `Infinity` never. */
  readonly patience: number;
  /** Milliseconds in which one wrong key is left out: it was for the text before this one. */
  readonly late?: number;
  /** The character that the hands have to show, or nothing. */
  onneed(character: string | undefined): void;
  /** The first key press. */
  onbegin?(): void;
  /** Every key that typed something, the first one too. `ends`: a line is over with it. */
  onpress?(did: Deed["did"], key: string, ends: boolean): void;
  onslip?(slip: Slip): void;
  /** Only in `flow`: the text was put right. How many letters were skipped, or added when below 0. */
  onrealign?(letters: number): void;
  /** A word is done, or a mistake was made: words in a row without a mistake, how much of the text
   * is behind, from 0 to 1, and letters a minute so far, counted as in the score. */
  onword?(run: number, share: number, speed: number): void;
  onfinish(typed: Typed): void;
}

/** Starts to listen. `finish` ends the text before its last letter, `stop` gives up. */
export function begin(
  field: HTMLTextAreaElement,
  session: Session,
): { finish: () => void; stop: () => void; typed: () => Typed } {
  const { lines, glue = " ", manner = "stop", page, fresh, patience, instead, late = 0 } = session;
  let lateUntil = performance.now() + late;
  const typing = new Typing(lines.join(glue), manner, glue);
  const { cells } = typing;
  /** Where the ball is when a line is over. Empty ones do not count, nor the single words of the rain. */
  const lineEnds = new Set<number>();
  /** The first letters of the lines of code that are indented. */
  const indented = new Set<number>();
  let length = 0;
  for (const line of glue ? lines : []) {
    if (glue === "\n" && /^\s/u.test(line)) indented.add(length + line.search(/\S|$/u));
    length += characters(line).length;
    if (line.trim()) lineEnds.add(length);
    length += glue.length;
  }
  const strokes: { key: string; at: number; hold: number }[] = [];
  /** The strokes whose key is still down. */
  const down = new Map<number, { hold: number }>();
  /** The first press: on the clock of the events, and on the one of the wall. */
  let first = 0;
  let began = 0;
  let over = false;

  let hesitation: ReturnType<typeof setTimeout> | undefined;
  let shown: string | undefined;
  const need = (character: string | undefined) => {
    if (character === shown) return;
    shown = character;
    session.onneed(character);
  };
  const moved = () => {
    clearTimeout(hesitation);
    page.moveCaret(typing.position);
    const next = cells[typing.position];
    if (next !== undefined && (patience <= 0 || fresh.has(next.toLowerCase()))) return need(next);
    need(undefined);
    if (patience < Number.POSITIVE_INFINITY) hesitation = setTimeout(() => need(next), patience);
  };

  /** Words in a row without a mistake. Words already done do not count twice. */
  let run = 0;
  let done = 0;
  let clean = true;
  /** Of the words done: letters right in the end. The time leaves out what a pause has too much. */
  let kept = 0;
  let spent = 0;
  const words = (slip: boolean) => {
    let news = slip && run > 0;
    if (slip) run = 0;
    for (; done < typing.position; done++) {
      if (typing.slipped(done)) clean = false;
      const mark = typing.mark(done);
      if (mark === RIGHT || mark === CORRECTED) kept += 1;
      const end = done > 0 && isBlank(cells[done]) && !isBlank(cells[done - 1]);
      if (!end && done < cells.length - 1) continue;
      run = clean ? run + 1 : 0;
      clean = true;
      news = true;
    }
    if (!news) return;
    const speed = speedOf({ version: 1, typed: done, right: kept, kept, time: spent });
    session.onword?.(run, typing.position / cells.length, speed);
  };

  const typed = (): Typed => ({
    strokes: strokes.map((stroke) => ({ ...stroke })),
    at: began,
    grain: clockGrain(strokes),
  });
  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(hesitation);
    session.onfinish(typed());
  };

  const pressed = (key: string, time: number, press: number, act: () => readonly number[]) => {
    if (over) return;
    // Whoever is used to writing the indentation goes on doing it, and it is no mistake.
    if (key === " " && indented.has(typing.position)) return;
    if (strokes.length === 0) {
      // The bar that opened the page, pressed twice, is not the first letter. Code may begin
      // with an empty line.
      if (isBlank(key) && key !== cells[typing.position]) return;
      if (key === ERASE || key === ERASE_WORD) return;
      if (key !== cells[typing.position] && time < lateUntil) {
        lateUntil = 0;
        return;
      }
      first = time;
      began = Date.now();
    }
    // Keyboards do not tell less than a millisecond: the rest is noise, and a third of the log.
    const last = strokes.at(-1)?.at ?? 0;
    const at = Math.max(Math.round(time - first), last);
    spent += Math.min(at - last, params.typing.longestPause);
    const stroke = { key, at, hold: 0 };
    strokes.push(stroke);
    down.set(press, stroke);

    const before = typing.position;
    for (const cell of act()) page.mark(cell, typing.mark(cell));
    // What is on the screen comes before what follows from it.
    if (typing.position !== before) moved();
    if (strokes.length === 1) session.onbegin?.();
    const deed = typing.presses.at(-1);
    if (!deed) return;
    // Not only where the ball is: it may have jumped over a letter that was skipped.
    let ends = false;
    for (let cell = before + 1; cell <= typing.position; cell++) ends ||= lineEnds.has(cell);
    session.onpress?.(deed.did, key, ends);
    const slip = deed.did === "wrong" || deed.did === "held";
    if (slip) {
      const next = typing.after(deed.cell);
      session.onslip?.({
        cell: deed.cell,
        wanted: cells[deed.cell] ?? "",
        typed: key,
        ...(next === undefined ? {} : { next }),
        held: deed.did === "held",
      });
    }
    // Whoever waits for the right key is not left to look for it.
    if (deed.did === "held" && deed.cell >= 0 && patience < Number.POSITIVE_INFINITY) {
      clearTimeout(hesitation);
      need(cells[deed.cell]);
    }
    const jumped = typing.position - before - 1;
    if (deed.did === "right" && manner === "flow" && jumped !== 0) session.onrealign?.(jumped);
    words(slip);
    if (typing.finished) finish();
  };

  const stop = listen(field, {
    type(character, at, press) {
      const next = cells[typing.position];
      const key = next !== undefined && instead?.get(next) === character ? next : character;
      pressed(key, at, press, () => typing.type(key));
    },
    erase: (at, press) => pressed(ERASE, at, press, () => typing.erase()),
    eraseWord: (at, press) => pressed(ERASE_WORD, at, press, () => typing.eraseWord()),
    release(press, hold) {
      const stroke = down.get(press);
      if (stroke) stroke.hold = Math.round(hold);
      down.delete(press);
    },
    indents: () => !over && indented.has(typing.position),
  });
  moved();

  return {
    finish,
    typed,
    stop() {
      over = true;
      clearTimeout(hesitation);
      stop();
      page.destroy();
    },
  };
}
