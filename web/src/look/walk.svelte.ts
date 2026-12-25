import { untrack } from "svelte";
import { play } from "./stairs";

/**
 * Goes to the step of now: when the page opens, and when a stop typed on another computer arrives
 * while it is open.
 */
export class Walk {
  /** Where it stands, and where it has set out from. */
  place = $state(0);
  start = $state(0);
  /** Jumps done: from 1 to 2 it has landed, and its trail goes away. */
  clock = $state(0);
  /** Where it touches, one step after the other. */
  readonly way: readonly number[];
  /** Where this jump ends, and how much of it is done. */
  readonly next: number;
  readonly share: number;

  /** `climb` touches every step on the way. `beat` is how long a jump lasts, in milliseconds. */
  constructor(here: () => number, from: number | undefined, climb = false, beat?: number) {
    this.place = this.start = from ?? untrack(here);
    this.way = $derived.by(() => {
      const [start, all] = [this.start, here() - this.start];
      const hop = climb ? Math.sign(all) : all;
      if (hop === 0) return [start];
      return Array.from({ length: all / hop + 1 }, (_, jump) => start + jump * hop);
    });
    this.next = $derived(this.way[this.way.indexOf(this.place) + 1] ?? here());
    this.share = $derived(this.place === here() ? 0 : this.clock % 1);
    $effect(() => {
      const goal = here();
      const place = untrack(() => this.place);
      if (place === goal) return undefined;
      this.start = place;
      const way = untrack(() => this.way);
      const jumps = way.length - 1;
      let stop: (() => void) | undefined;
      const waiting = setTimeout(() => {
        // To the end of the trail in any case: on a slow network it comes when the jump has begun.
        stop = play((beat ?? (jumps > 1 ? 400 : 620)) * (jumps + 1), (done) => {
          this.clock = done < 1 ? (jumps + 1) * done : 0;
          this.place = way[Math.min(jumps, Math.floor((jumps + 1) * done))] ?? goal;
        });
      }, 320);
      return () => {
        clearTimeout(waiting);
        stop?.();
      };
    });
  }
}
