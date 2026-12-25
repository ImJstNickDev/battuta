/** The beat of a game, which follows whoever types. Pure: milliseconds come in, nothing else. */

/** Between two beats. */
const [SHORTEST, LONGEST] = [260, 2400];
/** On time is so near to the beat: in milliseconds, or as a share of it when it is slow. */
const [NEAR, SHARE] = [90, 0.2];
/** Easier than the usual speed: what counts is to be on time. */
const EASY = 1.35;
/** How much of what somebody is early, or late, goes into the next beat, and into the tempo. */
const [LEAN_ON, FOLLOW] = [0.4, 0.15];
/** The first letters say how fast somebody goes today: until then the beat is only a guess. */
const [GUESSED, FOLLOW_FIRST] = [4, 0.6];
/** Who lets beats go by is looking for the keys. */
const SLOWER = 1.04;

const between = (value: number) => Math.min(LONGEST, Math.max(SHORTEST, value));

/** One beat of the ball, which touches the letter where the beat falls. */
export const BOUNCE: Keyframe[] = [
  { translate: "0 0", scale: "1.1 0.88", easing: "cubic-bezier(0.2, 0.6, 0.4, 1)" },
  { translate: "0 -0.8em", scale: "1", easing: "cubic-bezier(0.6, 0, 0.8, 0.4)", offset: 0.5 },
  { translate: "0 0", scale: "1.1 0.88" },
];

export class Pulse {
  /** Milliseconds from one beat to the next. */
  period: number;
  /** When a beat fell. The others follow from it. */
  beat = 0;
  #struck = 0;

  constructor(usual: number) {
    this.period = between((EASY * 60_000) / Math.max(1, usual));
  }

  /** The first letter gives the beat, and so does the one after a pause. */
  begin(now: number): void {
    this.beat = now;
  }

  /** A letter was right: was it on a beat? */
  strike(now: number): boolean {
    const since = now - this.beat;
    const passed = Math.max(1, Math.round(since / this.period));
    const late = since - passed * this.period;
    const onTime = Math.abs(late) <= Math.max(NEAR, SHARE * this.period);
    this.#struck += 1;
    if (this.#struck <= GUESSED) {
      this.beat = now;
      this.period = between(this.period + FOLLOW_FIRST * (since - this.period));
      return onTime;
    }
    this.beat = now - late * (1 - LEAN_ON);
    this.period = between(
      passed > 1 ? this.period * SLOWER : this.period + FOLLOW * Math.max(-this.period / 2, late),
    );
    return onTime;
  }
}
