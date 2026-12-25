<script lang="ts">
  import { tick } from "svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";

  interface Props {
    /** The path of one of our pages. */
    path: string;
    /** Only the word: the address comes out when the browser does not lend its clipboard. */
    bare?: boolean;
  }

  const { path, bare = false }: Props = $props();

  const link = $derived(location.origin + path);
  let copied = $state(false);
  let asked = $state(false);
  // svelte-ignore non_reactive_update
  let words: HTMLElement;

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      // Without a secure address the browser does not lend it: the hand can take the words.
      asked = true;
      await tick();
      getSelection()?.selectAllChildren(words);
    }
  }
</script>

<!-- A link to give to somebody. -->
<div class="share">
  {#if !bare || asked}<span class="address" bind:this={words}>{link}</span>{/if}
  <TextButton label={copied ? m.rivals_copied() : m.rivals_copy()} onpress={copy} />
  <div class="unseen" aria-live="polite" aria-atomic="true">{copied ? m.rivals_copied() : ""}</div>
</div>

<style>
  .share {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.5rem;
    align-items: baseline;
  }

  .address {
    font-weight: 700;
    overflow-wrap: anywhere;
    user-select: all;
  }
</style>
