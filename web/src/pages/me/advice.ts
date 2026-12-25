/** The one thing to do next, in words, with the place where it is done. */
import type { AdviceKind } from "../../metrics/advice";
import { m } from "../../paraglide/messages";
import type { Keys } from "./facts";
import type { HandsInUse } from "./fingers";
import { trainingOf } from "./places";
import { count, list } from "./say";

export interface Step {
  readonly title: string;
  readonly more?: string;
  readonly action: string;
  readonly href: string;
}

/** What only practice on the path makes better: the words say how to hold it there. */
const WORDS: Readonly<
  Record<
    Exclude<AdviceKind, "pairs" | "letters">,
    readonly [
      title: (hands: HandsInUse) => string,
      more: (about: HandsInUse & { amount: string }) => string,
    ]
  >
> = {
  mistakes: [m.me_advice_mistakes, m.me_advice_mistakes_more],
  eyes: [m.me_advice_eyes, m.me_advice_eyes_more],
  starts: [m.me_advice_starts, m.me_advice_starts_more],
  capitals: [m.me_advice_capitals, m.me_advice_capitals_more],
  marks: [m.me_advice_marks, m.me_advice_marks_more],
  digits: [m.me_advice_digits, m.me_advice_digits_more],
  space: [m.me_advice_space, m.me_advice_space_more],
};

const MOST = 3;

/** `next` is what comes next on the path: for whoever needs no advice, or none yet. */
export function adviceIn(
  keys: Keys | undefined,
  language: string,
  hands: HandsInUse,
  next: string,
  isTrained: (pair: string) => boolean,
): Step {
  const onPath = { action: m.me_path_go(), href: "/" };
  const none = { title: next, action: m.me_path_on(), href: "/" };
  const advice = keys?.advice;
  if (!keys || !advice) return none;
  const { what, on, amount } = advice;
  if (what !== "pairs" && what !== "letters") {
    const [title, more] = WORDS[what];
    return { title: title(hands), more: more({ ...hands, amount: count(amount, 1) }), ...onPath };
  }
  // A letter that is slow everywhere is practised after the ones that it follows most badly.
  const pairs = (
    what === "pairs"
      ? on
      : keys.times.pairs
          .map(({ pair }) => pair)
          .filter((pair) => on.some((one) => pair.endsWith(one)))
  )
    .filter(isTrained)
    .slice(0, MOST);
  if (pairs.length === 0) return none;
  return {
    title: m.me_train_title({ pairs: list(what === "pairs" ? pairs : on) }),
    more: m.me_train_more(),
    action: m.me_train_go(),
    href: trainingOf(language, pairs),
  };
}
