<script lang="ts" module>
  export interface Column {
    readonly key: string | number;
    readonly value: number;
    /** Ink, or the darker ground of what is not in question. */
    readonly on?: boolean;
    /** Written on it, if there is room. Who listens always hears it. */
    readonly number?: string;
  }
</script>

<script lang="ts">
  import Disc from "../../look/Disc.svelte";
  import Upright from "../../look/Upright.svelte";

  interface Props {
    items: readonly Column[];
    /** What the drawing shows, in words. */
    label: string;
    /** The value that fills the height: the highest one, if it is not said. */
    most?: number | undefined;
    /** Under the first and under the last column. */
    ends?: readonly [string, string] | undefined;
    /** The thing itself, on a page of its own: its label is written above it. */
    tall?: boolean;
    /** The last column is where you are now. */
    you?: boolean;
  }

  const { items, label, most, ends, tall = false, you = false }: Props = $props();
  const top = $derived(Math.max(1e-9, most ?? 0, ...items.map(({ value }) => value)));
  const numbers = $derived(items.flatMap(({ number }) => number ?? []));
  const long = $derived(numbers.some((number) => number.length > 2));
  /** Lower than this, a number would hang below the ground. */
  const LOW = 0.16;
</script>

<!-- Small steps, all from zero. Whoever cannot see them hears the sentence and the numbers. -->
<div class="columns" class:tall class:you class:long>
  {#if tall}<h2>{label}</h2>{/if}
  <div class="steps" role="img" aria-label={[label, numbers.join(", ")].filter(Boolean).join(": ")}>
    {#each items as { key, value, on = true, number }, index (key)}
      <i class:on style:height="{Math.max(3, (100 * value) / top)}%">
        {#if number && value > LOW * top}<b><Upright text={number} /></b>{/if}
        {#if you && index === items.length - 1}<span class="ball"><Disc /></span>{/if}
      </i>
    {/each}
  </div>
  {#if ends}<p aria-hidden="true"><span>{ends[0]}</span>{#if items.length > 1}<span>{ends[1]}</span>{/if}</p>{/if}
</div>

<style>
  .columns {
    --tall: max(5rem, calc(92 * var(--d)));
    --ball: max(2.25rem, calc(64 * var(--d)));

    min-width: 0;
  }

  .tall {
    --tall: max(11rem, calc(300 * var(--d)));
  }

  h2 {
    margin-bottom: 1rem;
    font-size: 1.75rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  .steps {
    display: flex;
    gap: clamp(2px, 0.4vw, 5px);
    align-items: end;
    height: var(--tall);
    /* The first column leans out to the left. */
    padding-left: calc(var(--tall) * 5 / 12);
  }

  .you .steps {
    margin-top: var(--ball);
  }

  i {
    flex: 1 1 0;
    min-width: 0;
    max-width: 9rem;
    background: var(--later);
    font-style: normal;
    container-type: inline-size;
    text-align: center;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .on {
    background: var(--done);
    color: var(--on-done);
  }

  b {
    display: block;
    padding-top: 0.25rem;
    font-size: clamp(1rem, 2.4vw, 2rem);
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.2;
  }

  /* It stands on the leaning step, and does not lean. */
  .ball {
    position: absolute;
    bottom: 100%;
    left: 50%;
    width: var(--ball);
    margin-left: calc(var(--ball) / -2);
    transform: skewX(calc(-1 * var(--lean)));
    transform-origin: 50% 100%;
  }

  /* Half a number is worse than none. */
  @container (width < 1.375rem) {
    b {
      display: none;
    }
  }

  @container (width < 2.5rem) {
    .long b {
      display: none;
    }
  }

  p {
    display: flex;
    justify-content: space-between;
    padding: 0.375rem 0 0 calc(var(--tall) * 5 / 12);
    font-size: 1.0625rem;
  }

  /* A day in two lines would not stand under its column. */
  span + span {
    white-space: nowrap;
  }
</style>
