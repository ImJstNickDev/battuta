<script lang="ts">
  import { tick } from "svelte";
  import { toTitle } from "../../look/focus";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";

  interface Props {
    url: string;
    /** The word that leaves it. */
    back: string;
    onback: () => void;
  }

  const { url, back, onback }: Props = $props();

  let told = $state("");
  let copied = $state(false);
  let words: HTMLElement;

  $effect(() => {
    void tick().then(toTitle);
    scrollTo(0, 0);
  });

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
      told = m.admin_link_copied();
    } catch {
      getSelection()?.selectAllChildren(words);
      told = m.admin_link_by_hand();
    }
  }
</script>

<!-- A link with its secret. It is on the screen only now. -->
<div class="once">
  <!-- In short pieces that stand up, so that a long one follows the slope from line to line. -->
  <p class="link" bind:this={words}>{#each url.match(/.{1,4}/gu) as piece, index (index)}<span>{piece}</span>{/each}</p>
  <SpaceBar alone label={copied ? m.admin_link_copy_again() : m.admin_link_copy()} onpress={copy} />
  <div class="told" aria-live="polite" aria-atomic="true">{told}</div>
  <p><TextButton label={back} onpress={onback} /></p>
</div>

<style>
  .once {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1.5rem;
  }

  .link {
    width: fit-content;
    /* Its foot goes to the right of its head. */
    max-width: calc(100% - 3.5rem);
    padding: 0.75rem 1.75rem;
    background: var(--strike);
    color: var(--on-strike);
    font-size: clamp(1.25rem, 2.4vw, 2.25rem);
    font-weight: 700;
    line-height: 1.35;
    user-select: all;
    transform: skewX(var(--lean));
    transform-origin: 0 0;
  }

  .link span {
    display: inline-block;
    transform: skewX(calc(-1 * var(--lean)));
  }

  .told {
    position: static;
    min-height: 1.35em;
    font-weight: 700;
  }
</style>
