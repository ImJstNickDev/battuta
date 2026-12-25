<script lang="ts" module>
  import type { Point } from "../../look/stairs";

  /** Where the ball was when somebody pressed the name of another part. */
  let from: Point | undefined;
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import Page from "../../app/Page.svelte";
  import { calm, during } from "../../look/stairs";
  import { m } from "../../paraglide/messages";
  import type { Asking } from "./asking.svelte";
  import { PARTS, type PartName } from "./parts";
  import Wrong from "./Wrong.svelte";

  interface Props {
    /** The part that is open. */
    part: PartName;
    title: string;
    lead: string;
    /** What the page has to read before it can show anything. */
    reading?: Asking;
    onagain?: () => void;
    children?: Snippet;
  }

  const { part, title, lead, reading, onagain, children }: Props = $props();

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
      ball.animate(frames, 420);
    }
    from = undefined;
  }
</script>

{#snippet told()}
  <nav aria-label={m.admin_parts()}>
    {#each Object.entries(PARTS) as [id, { href, name }] (id)}
      <a
        {href}
        aria-current={id === part ? "page" : undefined}
        data-name={name()}
        onclick={() => (from = ball && placeOf(ball))}
      >{name()}{#if id === part}<i {@attach hop}></i>{/if}</a>
    {/each}
  </nav>
{/snippet}

<Page ground="sky" here="admin" {title} name="{PARTS[part].name()}, {m.admin_name()}" {lead} {told}>
  {#if reading?.wrong}<Wrong text={reading.wrong} {...onagain && { onagain }} />{/if}
  {@render children?.()}
</Page>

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
    bottom: calc(100% - 0.25rem);
    left: calc(50% - 0.375rem);
    width: 0.75rem;
    height: 0.75rem;
    border-radius: 50%;
    background: var(--you);
    pointer-events: none;
  }
</style>
