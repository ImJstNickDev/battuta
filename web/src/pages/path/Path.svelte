<script lang="ts">
  import { tick } from "svelte";
  import Header from "../../app/Header.svelte";
  import type { PageProps } from "../../app/routes";
  import { branchPathOf } from "../../learn/path";
  import { toTitle } from "../../look/focus";
  import { app } from "../../state/app.svelte";
  import { repairOf } from "./items";
  import { findUnit } from "./place";
  import Unit from "./Unit.svelte";

  const { params }: PageProps = $props();

  /** Who has chosen to start again, and when: until midnight, the page does not ask them again. */
  const DROPPED = "battuta:dropped";
  const mine = $derived(`${app.today} ${app.info?.me?.id ?? "guest"}`);
  let dropped = $state(localStorage.getItem(DROPPED));

  function drop(): void {
    localStorage.setItem(DROPPED, mine);
    dropped = mine;
    // The button that was pressed is gone with its page.
    void tick().then(toTitle);
  }

  /** Yesterday may have been typed on another computer: the server knows, if it answers. */
  const heard = () =>
    Promise.race([app.sync(), new Promise((resolve) => setTimeout(resolve, 4000))]);

  const path = $derived(app.path);
  // With a wrong clock nobody knows which day was yesterday.
  const repair = $derived(params["unit"] || dropped === mine || app.ahead ? undefined : repairOf(app.streak));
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
  {#await heard()}
    <main class="battuta sky wait"><Header here="path" /></main>
  {:then}
    {#await import("./Rescue.svelte") then { default: Rescue }}<Rescue {repair} ondrop={drop} />{/await}
  {/await}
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
