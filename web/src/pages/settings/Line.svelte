<script lang="ts">
  import Disc from "../../look/Disc.svelte";

  interface Props {
    letters: readonly string[];
    /** The one to strike now. */
    at: number;
    /** Those left wrong. */
    wrong?: ReadonlySet<number>;
  }

  const { letters, at, wrong = new Set() }: Props = $props();
</script>

<!-- A line of a lesson in small: ink is typed, and the ball stands on what comes next. -->
<span aria-hidden="true"
  >{#each letters as letter, index (index)}<i class:later={index >= at} class:wrong={wrong.has(index)}
      >{letter}{#if index === at}<b><Disc /></b>{/if}</i
    >{/each}</span
>

<style>
  span {
    display: block;
    font-family: var(--face);
    line-height: 1.1;
    white-space: pre;
  }

  i {
    position: relative;
    font-style: normal;
  }

  .later {
    color: color-mix(in oklab, var(--ink), var(--ground) 24%);
  }

  .wrong {
    background: var(--done);
    color: var(--wrong);
  }

  b {
    position: absolute;
    bottom: 96%;
    left: calc(50% - 0.25em);
    width: 0.5em;
    height: 0.5em;
  }
</style>
