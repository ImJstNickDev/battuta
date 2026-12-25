/** A text that somebody leaves in the middle. */
import type { Manner, Stroke } from "../model";
import { press, replay } from "./replay";
import { characters, Typing } from "./typing";

/** Fewer letters than these are no page: whoever leaves so early has only looked at it. */
const LEAST = 50;

/**
 * What was typed of some prose, up to its last whole word: a shorter text, typed from the first
 * letter to the last. Nothing when it is too little to be worth keeping.
 */
export function cutShort(
  lines: readonly string[],
  manner: Manner,
  strokes: readonly Stroke[],
): { readonly lines: readonly string[]; readonly strokes: readonly Stroke[] } | undefined {
  let { reached } = replay(lines.join(" "), manner, strokes);
  if (reached < LEAST) return undefined;
  const kept: string[] = [];
  for (const line of lines) {
    const letters = characters(line);
    if (reached < letters.length) {
      const words = letters.slice(0, reached + 1).join("");
      const whole = words.slice(0, Math.max(0, words.lastIndexOf(" ")));
      // The dash alone belongs to what somebody is about to say.
      if (/[\p{L}\p{N}]/u.test(whole)) kept.push(whole);
      break;
    }
    kept.push(line);
    reached -= letters.length + 1;
    if (reached <= 0) break;
  }
  const typing = new Typing(kept.join(" "), manner);
  const end = strokes.findIndex((stroke) => {
    press(typing, stroke);
    return typing.finished;
  });
  return end < 0 ? undefined : { lines: kept, strokes: strokes.slice(0, end + 1) };
}
