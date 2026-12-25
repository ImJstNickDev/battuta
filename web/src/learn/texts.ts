/** Makes the text of a stop. The same request always gives the same text. */
import type { Course, Layout, Stop, Text, Unit } from "./types";

export interface TextRequest {
  readonly course: Course;
  readonly unit: Unit;
  readonly stop: Stop;
  readonly layout: Layout;
  /** Letters a minute, as a rule: with the minutes of the stop it gives the length of the text. */
  readonly usual: number;
  readonly seed: number;
  /** Codes of the sentences that the administrators do not want to see. */
  readonly hidden: ReadonlySet<string>;
  /** Pairs of letters that take this person longer than the others, the worst first. */
  readonly slow: readonly string[];
}

export function textFor(request: TextRequest): Promise<Text> {
  throw new Error(`not written yet: ${request.stop.id}`);
}

/** The code by which a sentence is known, whatever its place in its file. */
export function codeOf(sentence: string): string {
  throw new Error(`not written yet: ${sentence}`);
}
