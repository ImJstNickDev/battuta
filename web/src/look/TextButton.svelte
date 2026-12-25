<script lang="ts">
  interface Props {
    label: string;
    /** For who listens, when the word alone does not say enough: "Remove" and "Marta". */
    about?: string;
    /** An address, for a link that looks the same. */
    href?: string;
    onpress?: () => void;
    disabled?: boolean;
  }

  const { label, about = "", href, onpress, disabled = false }: Props = $props();
</script>

{#snippet words()}{label}{#if about}<span class="unseen">{" "}{about}</span>{/if}{/snippet}

<!-- An underlined word, for everything that is not the main thing to do. -->
{#if href}<a class="link" {href}>{@render words()}</a>
{:else}<button type="button" class="link" {disabled} onclick={onpress}>{@render words()}</button>{/if}

<style>
  .link {
    position: relative;
    display: inline-block;
    align-content: center;
    min-width: var(--finger);
    min-height: var(--finger);
    padding: 0.25rem 0;
    line-height: 1.2;
  }

  button:disabled {
    text-decoration: none;
    cursor: auto;
  }
</style>
