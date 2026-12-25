<script lang="ts">
  import type { PageProps } from "../../app/routes";
  import { canType, chordsFor, describe } from "../../learn/layouts";
  import type { Layout } from "../../learn/types";
  import Hands from "../../look/Hands.svelte";
  import { m } from "../../paraglide/messages";

  /**
   * Only in development: the hands on every keyboard. The address keeps what is chosen, such as
   * `/look/hands?layout=it-mac&known=fj&wanted=f&ground=mint&out=1,2`.
   */
  const LAYOUTS = Object.values(
    import.meta.glob<Layout>(
      ["../../../../content/layouts/*.json", "!**/licence.json"],
      { eager: true, import: "default" },
    ),
  );
  const EVERYTHING = "abcdefghijklmnopqrstuvwxyzàèéìòù0123456789 \n\t\b.,;:!?'\"()-[]{}<>@#€~`\\|/=+*&%$£^_";
  const GROUNDS = ["pink", "sky", "mint", "lilac", "lime", "sun"];

  // Every page takes them, but this one keeps its choices in the query.
  const { params: _ }: PageProps = $props();

  const asked = new URLSearchParams(location.search);
  let id = $state(asked.get("layout") ?? "it-windows");
  let known = $state(asked.get("known") ?? EVERYTHING);
  let wanted = $state(asked.get("wanted") ?? "");
  let ground = $state(asked.get("ground") ?? "pink");

  let out = $state(asked.get("out") ?? "");

  const layout = $derived.by((): Layout | undefined => {
    const found = LAYOUTS.find((one) => one.id === id) ?? LAYOUTS[0];
    return found && { ...found, out: out.split(",").filter(Boolean).map(Number) };
  });
  const met = $derived(new Set(known));
  const words = $derived({
    space: m.hands_space(),
    shift: m.hands_shift(),
    altGr: m.hands_alt_gr({ system: layout?.system ?? "any" }),
    enter: m.hands_enter(),
    backspace: m.hands_backspace(),
    tab: m.hands_tab(),
  });
  $effect(() =>
    history.replaceState(null, "", `?${new URLSearchParams({ layout: id, known, wanted, ground, out })}`),
  );
</script>

{#if layout}
  <main class="battuta {ground}">
    <form>
      <select aria-label="Keyboard" bind:value={id}>
        {#each LAYOUTS as { id: one } (one)}<option>{one}</option>{/each}
      </select>
      <select aria-label="Ground" bind:value={ground}>
        {#each GROUNDS as one (one)}<option>{one}</option>{/each}
      </select>
      <label>Known <input size="40" bind:value={known} /></label>
      <label>Wanted <input size="3" bind:value={wanted} /></label>
      <label>Not used <input size="12" bind:value={out} /></label>
      <button type="button" onclick={() => (wanted = "\n")}>Enter</button>
      <button type="button" onclick={() => (wanted = "\b")}>Backspace</button>
      <button type="button" onclick={() => (wanted = "\t")}>Tab</button>
      <output>
        {#if !wanted}Nothing to type{:else if !canType(layout, wanted)}Not on this keyboard{/if}
        {#each chordsFor(layout, wanted) as chord (chord)}
          {JSON.stringify(describe(layout, chord))}
        {/each}
      </output>
    </form>
    <div><Hands {layout} known={met} wanted={wanted || undefined} {words} /></div>
  </main>
{/if}

<style>
  main {
    display: grid;
    grid-template: 40% 1fr / minmax(0, 1fr);
    height: var(--height);
    padding: 0 var(--margin);
  }

  form {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    align-content: start;
    padding-top: 1rem;
    font-size: 1rem;
  }

  output {
    overflow-wrap: anywhere;
    width: 100%;
  }

  div {
    position: relative;
  }
</style>
