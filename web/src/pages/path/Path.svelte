<script lang="ts">
  import { tick } from "svelte";
  import Header from "../../app/Header.svelte";
  import type { PageProps } from "../../app/routes";
  import { toTitle } from "../../look/focus";
  import { app } from "../../state/app.svelte";
  import { branchPathOf } from "../../learn/path";
  import { findUnit } from "./place";
  import Unit from "./Unit.svelte";

  const { params }: PageProps = $props();

  /** The day on which somebody let a streak go: until midnight, the page does not ask again. */
  const DROPPED = "battuta:dropped";
  const mine = $derived(`${app.today} ${app.info?.me?.id ?? "guest"}`);
  let dropped = $state(localStorage.getItem(DROPPED));

  function drop(): void {
    localStorage.setItem(DROPPED, mine);
    dropped = mine;
    // The button that was pressed is gone with its page.
    void tick().then(toTitle);
  }

  const path = $derived(app.path);
  const repair = $derived(params["unit"] || dropped === mine ? undefined : app.streak.repair);
  /** The way that is on the page: the common path, or the branch that is open after it. */
  const found = $derived.by(() => {
    if (!path) return undefined;
    const { course, finished } = path;
    const asked = findUnit(course, params["unit"] ?? "");
    const open = asked ? asked.branch?.id : finished && app.settings.branch[course.language];
    const branch = course.branches.find(({ id }) => id === open);
    if (branch?.book) return { path, branch, book: branch.book };
    const own = branch ? branchPathOf(course, branch, app.runs, app.events) : path;
    if (!own || (finished && !asked && (!branch || own.finished))) return undefined;
    return { path: own, unit: asked?.unit ?? own.unit, among: branch?.units ?? course.units, branch };
  });
</script>

{#if !path}
  <main class="battuta sky wait"><Header here="path" /></main>
{:else if repair}
  {#await import("./Rescue.svelte") then { default: Rescue }}<Rescue {repair} ondrop={drop} />{/await}
{:else if !found}
  {#await import("./Fork.svelte") then { default: Fork }}<Fork />{/await}
{:else if found.book}
  {#key found.book}
    {#await import("./Reading.svelte") then { default: Reading }}
      <Reading course={path.course} branch={found.branch} book={found.book} />
    {/await}
  {/key}
{:else if found.unit}
  <Unit {...found} />
{/if}

<style>
  .wait {
    min-height: var(--height);
  }
</style>
