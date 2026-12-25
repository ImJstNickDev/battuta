/** Only for tests: runs with only what these pages look at. */
import type { Run, Stroke } from "../../model";

let made = 0;

/** A minute of a text that nobody has typed before, if nothing else is said. */
export const run = (own: Partial<Run> = {}): Run => ({
  id: String(++made),
  at: made * 1000,
  day: "2026-12-25",
  place: "test:60s",
  language: "it",
  layout: "it",
  lines: [`text ${made}`],
  glue: " ",
  manner: "stop",
  score: { version: 1, typed: 300, right: 290, kept: 300, time: 60_000 },
  grain: 1,
  ...own,
});

/** A press every tenth of a second, unless `gaps` says otherwise. */
export function typed(
  keys: string,
  gaps: Readonly<Record<number, number>> = {},
  gap = 100,
): Stroke[] {
  let at = 0;
  return Array.from(keys, (key, index) => {
    at += index > 0 ? (gaps[index] ?? gap) : 0;
    return { key, at, hold: 60 };
  });
}
