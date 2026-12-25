<script lang="ts">
  import { worn } from "./worn.svelte";

  interface Props {
    /** Another look than the one that is worn. */
    look?: string | undefined;
    /** The row of oneself: petrol, whatever is drawn on it. */
    me?: boolean;
  }

  const { look = worn.plate, me = false }: Props = $props();

  const id = $props.id();
  /** Two branches: they open from the middle. */
  const halves = $derived(look === "plate.laurel" ? ["left", "right"] : ["whole"]);
</script>

<!-- What stands behind a name. It fills the box around it, which needs `position: relative`, and
     its corners stay inside unless the box is very high. Each drawing is a file of its own: only who sees it downloads it.
     It repeats a piece of 120 by 60, as high as the band. -->
{#if me || look !== "plain"}
  <div class="plate" class:me class:carpet={look === "plate.carpet"} aria-hidden="true">
    {#if look !== "plain"}
      {#each halves as half (half)}
        <svg class={half} viewBox="0 0 4000 60" preserveAspectRatio="xMinYMid slice">
          <pattern id="{id}{half}" width="120" height="60" patternUnits="userSpaceOnUse">
            <use href="/looks/{look}.svg#look" />
          </pattern>
          <rect width="4000" height="60" fill="url(#{id}{half})" />
        </svg>
      {/each}
    {/if}
    {#if look === "plate.carpet"}
      {#each ["start", "end"] as side (side)}
        <svg class="fringe {side}" viewBox="0 0 12 60"><use href="/looks/{look}.svg#end" /></svg>
      {/each}
    {/if}
  </div>
{/if}

<style>
  /* Registered, they are worked out here: Safari does not tell a file which theme the page has. */
  @property --band {
    syntax: "<color>";
    inherits: true;
    initial-value: transparent;
  }

  @property --mark {
    syntax: "<color>";
    inherits: true;
    initial-value: transparent;
  }

  @property --light {
    syntax: "<color>";
    inherits: true;
    initial-value: transparent;
  }

  @property --warm {
    syntax: "<color>";
    inherits: true;
    initial-value: transparent;
  }

  @property --cool {
    syntax: "<color>";
    inherits: true;
    initial-value: transparent;
  }

  /* Two tones of the ground, close to each other: a name has to stay easy to read over them. */
  .plate {
    --band: color-mix(in srgb, var(--ground), var(--later) 35%);
    --mark: var(--later);
    --light: light-dark(
      color-mix(in srgb, var(--ground), #ffffff 55%),
      color-mix(in srgb, var(--ground), #000000 35%)
    );
    --warm: light-dark(
      color-mix(in srgb, var(--later), #ff8a3c 60%),
      color-mix(in srgb, var(--later), #c4601f 42%)
    );
    --cool: color-mix(in srgb, var(--later), var(--hand) 75%);

    position: absolute;
    inset: 0 0.75rem;
    background: var(--band);
    transform: skewX(var(--lean));
  }

  .me {
    --band: var(--you);
    --mark: color-mix(in srgb, var(--you), var(--on-you) 18%);
    --light: color-mix(in srgb, var(--you), light-dark(#000000, #ffffff) 22%);
    --warm: color-mix(in srgb, var(--you), #ff9a4d 38%);
    --cool: color-mix(in srgb, var(--you), light-dark(#000000, #ffffff) 30%);
  }

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .left,
  .right {
    width: 50%;
  }

  .left {
    transform: scaleX(-1);
  }

  .right {
    left: 50%;
  }

  /* Its edges are waves, and it ends in threads. */
  .carpet {
    background: none;
  }

  .fringe {
    inset: 0 100% 0 auto;
    width: auto;
  }

  .fringe.end {
    inset: 0 auto 0 100%;
  }

  @media (forced-colors: active) {
    .plate {
      background: var(--band);
    }

    svg {
      display: none;
    }
  }
</style>
