import { on } from "svelte/events";
import { reached } from "./focus";
import { endOf, LEAN, type Stage, type Step } from "./stairs";

/** Steps that somebody moves by hand, when the window is too narrow for all of them. */
export class Slide {
  /** How far from where they stand by themselves. */
  by = $state(0);
  /** How far to the left they are. */
  readonly moved: number;
  readonly #steps: () => readonly Step[];
  readonly #stage: () => Stage | undefined;
  readonly #shift: () => number;
  readonly #still: () => boolean;

  /**
   * `shift` is where they stand by themselves, `held` how much of the hand is still felt, and
   * `still` whether the ball is where it has to be.
   */
  constructor(
    steps: () => readonly Step[],
    stage: () => Stage | undefined,
    shift: () => number,
    { held = () => 1, still = () => true }: { held?: () => number; still?: () => boolean } = {},
  ) {
    [this.#steps, this.#stage, this.#shift, this.#still] = [steps, stage, shift, still];
    const most = $derived.by(() => {
      const [last, room] = [steps().at(-1), stage()];
      return last && room ? Math.max(shift(), endOf(last, room)) : 0;
    });
    this.moved = $derived(Math.max(0, Math.min(most, shift() + this.by * held())));
  }

  #to(place: number): void {
    this.by = place - this.#shift();
  }

  /** For what holds the list of the steps. */
  readonly hand = (element: HTMLElement) => {
    let finger = 0;
    const listening = [
      // A wheel goes up and down, and the page may need it.
      on(element, "wheel", ({ ctrlKey, deltaX, deltaY }) => {
        const across = Math.abs(deltaX) > Math.abs(deltaY);
        if (ctrlKey || (!across && document.documentElement.scrollHeight > innerHeight)) return;
        this.#to(this.moved + (across ? deltaX : deltaY));
      }),
      on(element, "pointerdown", ({ clientX }) => (finger = clientX)),
      on(element, "pointermove", ({ pointerType, clientX }) => {
        if (pointerType === "touch") this.#to(this.moved + finger - clientX);
        finger = clientX;
      }),
      // A step that the keyboard reaches comes into the window. Under a ball on its way the steps
      // move by themselves, and what they need now is not what they need when it lands.
      on(element, "focusin", ({ target }) => {
        if (!reached(target) || !this.#still()) return;
        const items = [...(element.querySelector("ol")?.children ?? [])];
        const step = this.#steps()[items.findIndex((one) => one.contains(target))];
        const stage = this.#stage();
        if (!step || !stage) return;
        const left = step.x - LEAN * step.height - stage.margin;
        const least = Math.min(left, step.x + step.width - stage.width);
        this.#to(Math.max(least, Math.min(left, this.moved)));
      }),
    ];
    return () => listening.forEach((stop) => stop());
  };
}
