<script module lang="ts">
  /** The branch that was just pressed: it keeps the focus on its own page. */
  let pressed = "";
</script>

<script lang="ts">
  import { named } from "../../app/names";
  import type { Course } from "../../learn/types";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { followed } from "./place";

  const { course }: { course: Course } = $props();

  const open = $derived(app.settings.branch[course.language]);
  const branches = $derived(followed(course, app.runs));

  function choose(id: string): void {
    pressed = id;
    app.set("branch", { ...app.settings.branch, [course.language]: id });
  }

  const keep = (id: string) => (button: HTMLElement) => {
    if (pressed !== id) return;
    button.focus();
    pressed = "";
  };
</script>

<!-- From one branch to another is one click. With one alone there is nothing to choose. -->
{#if branches.some(({ id }) => id !== open)}
  <ul aria-label={m.path_followed()}>
    {#each branches as { id, names } (id)}
      <li>
        <button
          type="button"
          class:on={id === open}
          aria-current={id === open}
          onclick={() => choose(id)}
          {@attach keep(id)}
          ><Upright text={named(names)} /></button
        >
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-left: 0.75rem;
  }

  button {
    min-height: 2.25rem;
    padding: 0 1rem;
    background: var(--later);
    font-weight: 700;
    transform: skewX(var(--lean));
  }

  button:hover {
    background: color-mix(in oklab, var(--later), var(--ink) 14%);
  }

  .on,
  .on:hover {
    background: var(--done);
    color: var(--on-done);
  }
</style>
