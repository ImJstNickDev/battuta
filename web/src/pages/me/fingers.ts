/** The names of the fingers, from the left little finger, 0, to the right one, 9. */
import params from "../../../../shared/params.json" with { type: "json" };
import type { FingerTime } from "../../metrics/times";
import { m } from "../../paraglide/messages";

/** Without the thumbs: they only have the space bar. */
export const FINGERS = [0, 1, 2, 3, 6, 7, 8, 9] as const;

const SURE = params.metrics.pair.sure;

const NAMES = [
  m.me_finger_little,
  m.me_finger_ring,
  m.me_finger_middle,
  m.me_finger_index,
  m.me_finger_thumb,
] as const;

/** `metrics` counts fingers without naming them. */
const nameOf = (finger: number) => NAMES[Math.min(finger, 9 - finger)] ?? m.me_finger_thumb;

/** "Left ring finger". */
export const fingerName = (finger: number): string =>
  nameOf(finger)({ side: finger < 5 ? "left" : "right" });

/** "Ring": the hands beside it say the rest. */
export const shortFinger = (finger: number): string => nameOf(finger)({ side: "none" });

/** The slowest finger, only when it surely is slower than the person's own pace. */
export const slowestOf = (fingers: readonly FingerTime[]): FingerTime | undefined =>
  fingers.filter(({ sure }) => sure > SURE).toSorted((one, two) => two.times - one.times)[0];
