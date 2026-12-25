<script lang="ts" module>
  import type { Point } from "../look/stairs";

  /** Where the ball was when somebody pressed the name of another part. */
  let from: Point | undefined;
</script>

<script lang="ts">
  import { calm, during, HOP } from "../look/stairs";

  interface Props {
    /** What they are parts of, for who listens. */
    label: string;
    parts: Readonly<Record<string, { readonly href: string; readonly name: () => string }>>;
    /** The part that is open. */
    part: string;
  }

  const { label, parts, part }: Props = $props();

  let ball: HTMLElement | undefined;

  function placeOf(element: HTMLElement): Point {
    const { x, y } = element.getBoundingClientRect();
    return [x + scrollX, y + scrollY];
  }

  function hop(arrived: HTMLElement): void {
    ball = arrived;
    const to = placeOf(ball);
    if (from && !calm()) {
      const start: Point = [from[0] - to[0], from[1] - to[1]];
      const frames = Array.from({ length: 17 }, (_, index) => {
        const [x, y] = during(start, [0, 0], 28, index / 16);
        return { transform: `translate(${x}px, ${y}px)` };
      });
      ball.animate(frames, HOP);
    }
    from = undefined;
  }
</script>

<!-- The names of the parts of a page: the ball rests on the one that is open. -->
<nav aria-label={label}>
  {#each Object.entries(parts) as [id, { href, name }] (id)}
    <a
      {href}
      aria-current={id === part ? "page" : undefined}
      data-name={name()}
      onclick={() => (from = ball && placeOf(ball))}
    >{name()}{#if id === part}<i {@attach hop}></i>{/if}</a>
  {/each}
</nav>

<style>
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 1.75rem;
    margin-top: 1.5rem;
  }

  a {
    position: relative;
    display: inline-grid;
    align-content: center;
    min-width: var(--finger);
    min-height: var(--finger);
  }

  /* The room of the thick letters: nothing moves when another part opens. */
  a::after {
    height: 0;
    overflow: hidden;
    visibility: hidden;
    font-weight: 800;
    content: attr(data-name);
  }

  a[aria-current] {
    font-weight: 800;
    text-decoration: none;
  }

  /* You are here: the ball rests on the word, as it does in the name of the app. */
  i {
    position: absolute;
    top: calc(50% - 1.35rem);
    left: calc(50% - 0.375rem);
    width: 0.75rem;
    height: 0.75rem;
    border-radius: 50%;
    background: var(--you);
    pointer-events: none;
  }

  @media (pointer: coarse) {
    nav {
      row-gap: 0;
      margin-top: 1rem;
    }
  }
</style>
