/** Types a run again, press by press, as it was typed. */
import params from "../../../../shared/params.json";
import { characters, type Mark, Typing } from "../../engine/typing";
import { ERASE, ERASE_WORD, type Run, type Stroke } from "../../model";

export interface Frame {
  /** The next letter to type. */
  readonly position: number;
  readonly marks: readonly Mark[];
  /** Pressed here, and wrong: the ball has not moved. */
  readonly held?: string;
}

export interface Playback {
  readonly cells: readonly string[];
  /** Milliseconds from the first press: a long pause counts as in the score. */
  readonly times: readonly number[];
  readonly length: number;
  /** The first press of every mistake. */
  readonly slips: readonly number[];
  /** What is on the page after some presses. */
  after(presses: number): Frame;
}

function press(typing: Typing, stroke: Stroke | undefined): void {
  if (stroke?.key === ERASE) typing.erase();
  else if (stroke?.key === ERASE_WORD) typing.eraseWord();
  else if (stroke) typing.type(stroke.key);
}

export function playbackOf(run: Run, strokes: readonly Stroke[]): Playback {
  const { lines, glue, manner } = run;
  const start = () => new Typing(lines.join(glue), manner, glue);

  let time = 0;
  const times = strokes.map(({ at }, index) => {
    const pause = at - (strokes[index - 1]?.at ?? at);
    return (time += Math.min(Math.max(pause, 0), params.typing.longestPause));
  });

  // What every press did is known only at the end: a later one can explain it.
  const whole = start();
  for (const stroke of strokes) press(whole, stroke);
  const deeds = whole.presses;
  const wrong = (index: number) => deeds[index]?.did === "wrong" || deeds[index]?.did === "held";
  const slips = strokes.flatMap((_, index) => (wrong(index) && !wrong(index - 1) ? [index] : []));

  let typing = start();
  let done = 0;
  return {
    cells: whole.cells,
    times,
    length: time,
    slips,
    after(presses) {
      if (presses < done) [typing, done] = [start(), 0];
      for (; done < presses; done++) press(typing, strokes[done]);
      const last = strokes[presses - 1];
      const stuck = typing.presses[presses - 1]?.did === "held";
      return {
        position: typing.position,
        marks: typing.cells.map((_, index) => typing.mark(index)),
        ...(stuck && last && { held: last.key }),
      };
    },
  };
}

/** How many presses are done at a time. */
export function pressesAt({ times }: Playback, time: number): number {
  const next = times.findIndex((at) => at > time);
  return next < 0 ? times.length : next;
}

export interface Line {
  readonly from: number;
  readonly cells: readonly string[];
}

/**
 * The lines of a run, cut again after a space where they are longer than the window is wide. In
 * prose all of them are, or one word would stay alone in every second line.
 */
export function linesOf(run: Run, cells: readonly string[], columns: number): readonly Line[] {
  const long = run.glue === " " && run.lines.some((text) => characters(text).length > columns);
  const all: Line[] = [];
  let from = 0;
  for (const text of long ? [run.lines.join(run.glue)] : run.lines) {
    const end = Math.min(cells.length, from + characters(text).length + (run.glue === "" ? 0 : 1));
    while (from < end) {
      const rest = cells.slice(from, end);
      // The space at the end needs no room.
      const last = rest.slice(0, columns + 1).lastIndexOf(" ");
      const space = last < 0 ? rest.indexOf(" ") : last;
      const to = rest.length <= columns + 1 || space < 0 ? end : from + space + 1;
      all.push({ from, cells: cells.slice(from, to) });
      from = to;
    }
  }
  return all;
}
