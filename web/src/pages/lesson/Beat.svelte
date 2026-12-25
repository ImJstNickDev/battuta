<script lang="ts">
  import { untrack } from "svelte";
  import { characters } from "../../engine/typing";
  import { calm } from "../../look/stairs";
  import { m } from "../../paraglide/messages";
  import Count from "./Count.svelte";
  import { Pulse } from "./pulse";
  import Typing, { type Rules, type TypingProps } from "./Typing.svelte";

  const { onfinish, usual, lines, ...rest }: TypingProps = $props();

  const pulse = untrack(() => new Pulse(usual));
  const letters = untrack(() => characters(lines.join(rest.glue ?? " ")).length);
  const first = pulse.period;

  let taken = $state(0);
  /** The letter was wrong, and the ball waits: it is not on time any more. */
  let held = false;
  let started = false;
  let bouncing: Animation | undefined;

  /** The ball touches the letter on every beat. With less motion it only grows
   * and shrinks a little: at this pace a colour that comes and goes would flash. */
  const STEPS = [
    { translate: "0 0", scale: "1.1 0.88", easing: "cubic-bezier(0.2, 0.6, 0.4, 1)" },
    { translate: "0 -0.8em", scale: "1", easing: "cubic-bezier(0.6, 0, 0.8, 0.4)", offset: 0.5 },
    { translate: "0 0", scale: "1.1 0.88" },
  ];
  const STILL = [{ scale: "1" }, { scale: "0.86", offset: 0.5 }, { scale: "1" }];

  /** Puts the ball where the beat is. */
  function follow(now: number): void {
    if (!bouncing) return;
    bouncing.playbackRate = first / pulse.period;
    // The beat may be a little ahead: one more keeps the time above zero.
    bouncing.currentTime = ((now - pulse.beat) / pulse.period + 1) * first;
  }

  const rules: Rules = {
    flat: true,
    open(ball) {
      bouncing = ball.animate(calm() ? STILL : STEPS, { duration: first, iterations: Infinity });
      pulse.begin(performance.now());
      return () => bouncing?.cancel();
    },
    press(did) {
      const now = performance.now();
      if (did !== "right") {
        held = true;
        return;
      }
      // The first letter gives the beat.
      const onTime = started ? pulse.strike(now) : true;
      if (!started) pulse.begin(now);
      started = true;
      if (onTime && !held) taken += 1;
      held = false;
      follow(now);
    },
    run(going) {
      if (going) {
        pulse.begin(performance.now());
        bouncing?.play();
      } else bouncing?.pause();
    },
  };
</script>

<Typing
  {...rest}
  {lines}
  {usual}
  {rules}
  onfinish={(written) => onfinish({ ...written, words: { taken, all: letters } })}
>
  {#snippet counter()}
    <Count value={taken} /><span>{m.lesson_on_time({ count: taken })}</span>
  {/snippet}
</Typing>
