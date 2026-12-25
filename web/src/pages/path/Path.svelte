<script lang="ts" module>
  import { app } from "../../state/app.svelte";
  import { comes, fork, reading } from "./parts";

  /** Nobody looks at a page where the way, the book or the branches are still missing. */
  export async function ready(): Promise<void> {
    const { finished, course } = app.path ?? {};
    const branch = finished && course ? app.settings.branch[course.language] : undefined;
    await comes(course?.branches.find(({ id }) => id === branch)?.book);
    if (finished) await fork();
  }
</script>

<script lang="ts">
  import { tick } from "svelte";
  import type { PageProps } from "../../app/routes";
  import Wait from "../../app/Wait.svelte";
  import { branchPathOf } from "../../learn/path";
  import { toTitle } from "../../look/focus";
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
  <Wait ground="sky" here="path" />
{:else if repair}
  {#await Promise.all([import("./Rescue.svelte"), heard()])}
    <Wait ground="sky" />
  {:then [{ default: Rescue }]}
    <Rescue {repair} ondrop={drop} />
  {/await}
{:else if !found}
  {#await fork() then { default: Fork }}<Fork />{/await}
{:else if found.book}
  {#key found.book}
    {#await reading() then { default: Reading }}
      <Reading course={path.course} branch={found.branch} book={found.book} />
    {/await}
  {/key}
{:else if found.unit}
  <Unit {...found} />
{/if}
