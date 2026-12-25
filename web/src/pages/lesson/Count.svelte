<script lang="ts">
  import { pop } from "../../look/stairs";

  /** `still`: it changes all the time, and does not ask to be looked at. */
  const { value, still = false }: { value: number; still?: boolean } = $props();
</script>

<!-- A number that grows while somebody types. Every digit is already there and only moves: another
     text would make the browser work out the page again, in the middle of a word. -->
<b aria-hidden="true" {@attach (number) => (still ? undefined : pop(number, value))}>
  {#each [100, 10, 1] as place (place)}
    <i class:off={value < place && place > 1} style:transform="translateY({-(Math.floor(value / place) % 10)}em)">
      {#each { length: 10 } as _, digit (digit)}<span>{digit}</span>{/each}
    </i>
  {/each}
</b>

<style>
  b {
    display: flex;
    overflow: clip;
    height: 1em;
    font-size: 3.25rem;
    font-weight: 800;
    font-feature-settings: "tnum";
    letter-spacing: -0.03em;
    line-height: 1;
    transform-origin: 100% 50%;
    will-change: transform;
  }

  i {
    font-style: normal;
  }

  span {
    display: block;
  }

  .off {
    visibility: hidden;
  }
</style>
