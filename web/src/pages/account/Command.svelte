<script lang="ts">
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";

  const { text }: { text: string } = $props();

  let copied = $state(false);
  let words: HTMLElement;

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      // Without a secure address the browser does not lend its clipboard: the old way still works,
      // and where it does not, the words are there, chosen, for the hand.
      getSelection()?.selectAllChildren(words);
      copied = document.execCommand("copy");
    }
  }
</script>

<!-- Something to type in the terminal of the server. -->
<div class="command">
  <code bind:this={words}>{text}</code>
  <TextButton label={copied ? m.account_copied() : m.account_copy()} about={text} onpress={copy} />
  <div class="unseen" aria-live="polite" aria-atomic="true">{copied ? m.account_copied() : ""}</div>
</div>

<style>
  .command {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.25rem;
    align-items: baseline;
    margin-top: calc(10 * var(--d));
    font-size: max(1.125rem, calc(23 * var(--d)));
  }

  code {
    font-family: ui-monospace, monospace;
    font-size: max(1rem, 0.75em);
    overflow-wrap: anywhere;
    user-select: all;
  }
</style>
